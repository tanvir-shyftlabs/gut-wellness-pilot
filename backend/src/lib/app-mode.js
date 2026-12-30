const fs = require('fs');

const MODES = ['participant', 'study', 'admin'];
const READ = ['GET', 'HEAD'];
const SCREENS = ['/', '/welcome', '/consent', '/about-you', '/questions', '/generating', '/report', '/download', '/feedback'];
const STUDY_FILES = ['study', 'study.html', 'study.txt'];

// AI-Pilot [AAP-822]: validate APP_MODE; unset or empty means participant
function parseAppMode(env = process.env) {
  const mode = env.APP_MODE || 'participant';
  if (!MODES.includes(mode)) {
    const err = new Error('invalid APP_MODE');
    err.code = 'invalid_app_mode';
    throw err;
  }
  return mode;
}

// AI-Pilot [AAP-822]: top-level names the static export put in public, minus study files
function listAssets(publicDir) {
  try {
    return new Set(fs.readdirSync(publicDir).filter((n) => !STUDY_FILES.includes(n)));
  } catch {
    return new Set();
  }
}

const under = (pathname, base) => pathname === base || pathname.startsWith(base + '/');
const underAny = (pathname, bases) => bases.some((b) => under(pathname, b));

// AI-Pilot [AAP-822]: per-mode allowlist on decoded pathname; exact or segment-boundary match only
function isAllowed(mode, method, pathname, assets = new Set()) {
  // AI-Pilot [AAP-822]: deny dot segments, backslash and NUL so findFile cannot escape the allowed prefix
  if (/[\\\0]/.test(pathname) || pathname.split('/').some((seg) => seg === '..' || seg === '.')) return false;
  const read = READ.includes(method);
  if (pathname === '/health' || pathname === '/api/health') return read;
  if (mode === 'admin') return method === 'POST' && pathname === '/api/admin/consent/withdraw';
  if (mode === 'study') {
    if (pathname === '/api/study/metrics') return method === 'GET';
    return read && (underAny(pathname, ['/_next', ...STUDY_FILES.map((f) => '/' + f)]) || pathname === '/favicon.ico');
  }
  if (underAny(pathname, ['/api/report', '/api/consent', '/api/feedback', '/api/events', '/api/config'])) return true;
  if (!read) return false;
  if (SCREENS.includes(pathname)) return true;
  const top = pathname.split('/')[1];
  return top !== '' && assets.has(top) && under(pathname, '/' + top);
}

// AI-Pilot [AAP-822]: empty-body 404 for disallowed requests; returns true when allowed
function appModeGuard(mode, assets) {
  return (req, res, pathname) => {
    if (isAllowed(mode, req.method, pathname, assets)) return true;
    res.writeHead(404, { 'Content-Length': '0' });
    res.end();
    return false;
  };
}

module.exports = { parseAppMode, isAllowed, appModeGuard, listAssets };
