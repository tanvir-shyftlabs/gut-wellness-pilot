const http = require('http');
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('./lib/config');
const { log } = require('./lib/logger');
const { parseAppMode, appModeGuard, listAssets } = require('./lib/app-mode');
const { handleFeedback } = require('./api/feedback');
// AI-Pilot [AAP-825]: public funnel-event handler
const { handleEvents } = require('./api/events');
// AI-Pilot [AAP-830, AAP-849]: report route and AI_FAKE startup check
const { handleReport } = require('./api/report');
const { assertFakeAllowed } = require('./lib/gemini');
// AI-Pilot [AAP-831]: IAP-gated study metrics handler
const { handleStudyMetrics } = require('./api/study-metrics');
// AI-Pilot [AAP-838]: IAP-gated admin withdrawal handler
const { handleAdminWithdraw } = require('./api/admin-withdraw');
// AI-Pilot [AAP-832]: public config and consent handlers
const { handleConfig } = require('./api/config');
const { handleConsent } = require('./api/consent');
// AI-Pilot [AAP-823]: CSP/HSTS and standard security headers
const { inlineScriptHashes, applySecurityHeaders } = require('./lib/security-headers');

// AI-Pilot [AAP-819, AAP-830]: validate env at startup; all variables have defaults
const config = loadConfig();

// AI-Pilot [AAP-830]: refuse to serve fixtures on Cloud Run outside synthetic mode
try {
  assertFakeAllowed(config);
} catch (err) {
  log({ severity: 'ERROR', errorCode: err.code });
  process.exit(1);
}

const port = Number(process.env.PORT) || 3000;
const publicDir = path.resolve(__dirname, '..', 'public');
// AI-Pilot [AAP-823]: hash inline bootstrap scripts once at startup
const scriptHashes = inlineScriptHashes(publicDir);

// AI-Pilot [AAP-822]: fail startup on unknown APP_MODE, before listen
let appMode;
try {
  appMode = parseAppMode();
} catch (err) {
  log({ severity: 'ERROR', errorCode: err.code || 'invalid_app_mode' });
  process.exit(1);
}
const guard = appModeGuard(appMode, listAssets(publicDir));
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.map': 'application/json',
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

// AI-Pilot [AAP-819]: static health body, no Firestore call
function health(req, res) {
  return sendJson(res, 200, { status: 'ok' });
}

// API routes live under /api; add handlers here.
function handleApi(req, res, pathname) {
  if (pathname === '/api/health') return health(req, res);
  // AI-Pilot [AAP-826]: anonymous feedback route
  if (pathname === '/api/feedback') return handleFeedback(req, res);
  // AI-Pilot [AAP-825]: public route, abuse bounded by EVENTS_DAILY_CAP
  if (pathname === '/api/events') return handleEvents(req, res);
  // AI-Pilot [AAP-830]: public route, bounded by the pilot gate
  if (pathname === '/api/report') return handleReport(req, res);
  // AI-Pilot [AAP-832]: public participant routes; consent bounded by CONSENT_DAILY_CAP
  if (pathname === '/api/config') return handleConfig(req, res);
  if (pathname === '/api/consent') return handleConsent(req, res);
  // AI-Pilot [AAP-831]: study-mode only (app-mode guard), IAP-checked in the handler
  if (pathname === '/api/study/metrics') return handleStudyMetrics(req, res);
  // AI-Pilot [AAP-838]: admin-mode only (app-mode guard), IAP-checked in the handler
  if (pathname === '/api/admin/consent/withdraw') return handleAdminWithdraw(req, res);
  return sendJson(res, 404, { error: 'Not found' });
}

// A real file, then `<path>.html` and `<path>/index.html` (static-export routes); null when none exists.
function findFile(pathname) {
  const target = path.resolve(publicDir, '.' + pathname);
  if (target !== publicDir && !target.startsWith(publicDir + path.sep)) return null;
  for (const candidate of [target, target + '.html', path.join(target, 'index.html')]) {
    try {
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch {}
  }
  return null;
}

function route(req, res, pathname) {
  // AI-Pilot [AAP-819]: /health matched before the API and static fallback
  if (pathname === '/health') return health(req, res);
  if (pathname === '/api' || pathname.startsWith('/api/')) return handleApi(req, res, pathname);
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Method not allowed' });
  const file = findFile(pathname) || path.join(publicDir, 'index.html');
  fs.readFile(file, (err, data) => {
    if (err) return sendJson(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}

// AI-Pilot [AAP-819]: global error handler; logs name/code only, never message or request data
function handleError(err, req, res, pathname) {
  const code = err && (err.code || err.name);
  const errorCode = typeof code === 'string' || typeof code === 'number' ? String(code).slice(0, 64) : 'unknown';
  if (errorCode === 'payload_too_large') {
    if (!res.headersSent) {
      res.writeHead(413, { 'Content-Type': 'application/json', Connection: 'close' });
      res.end(JSON.stringify({ error: 'payload_too_large' }));
    }
    res.on('finish', () => req.destroy());
    return;
  }
  log({ severity: 'ERROR', route: pathname, method: req.method, errorCode });
  if (res.headersSent) return res.destroy();
  sendJson(res, 500, { error: 'internal' });
}

const server = http.createServer((req, res) => {
  // AI-Pilot [AAP-823]: set first so error responses carry the headers too
  applySecurityHeaders(res, scriptHashes);
  // AI-Pilot [AAP-819]: request log with pathname only, never the query string
  const started = process.hrtime.bigint();
  let logRoute;
  try {
    logRoute = new URL(req.url, 'http://localhost').pathname;
  } catch {
    logRoute = undefined;
  }
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    log({ severity: 'INFO', route: logRoute, method: req.method, status: res.statusCode, durationMs: Math.round(durationMs) });
  });

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    return sendJson(res, 400, { error: 'Bad request' });
  }
  // AI-Pilot [AAP-823]: API responses are never cached, incl. guard 404s
  if (pathname === '/api' || pathname.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  // AI-Pilot [AAP-822]: allowlist runs before any handler or SPA fallback
  if (!guard(req, res, pathname)) return;
  Promise.resolve()
    .then(() => route(req, res, pathname))
    .catch((err) => handleError(err, req, res, logRoute));
});

// AI-Pilot [AAP-819]: structured startup log
server.listen(port, () => log({ severity: 'INFO', outcome: 'listening' }));
