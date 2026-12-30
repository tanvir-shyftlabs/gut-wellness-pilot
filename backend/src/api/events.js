const { readJson } = require('../lib/body');
const { loadConfig } = require('../lib/config');
const { isConfigured, notConfigured } = require('../lib/firestore');
const { incrementCapped, incrementDaily } = require('../lib/counters');
const { dayKey } = require('../lib/day');
const { log } = require('../lib/logger');

// AI-Pilot [AAP-825]: allowed funnel event names
const EVENT_NAMES = ['started', 'consented', 'completed', 'pdf_downloaded', 'client_error'];

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

// AI-Pilot [AAP-825]: public anonymous counter; body is {name} only, nothing from it is logged
async function handleEvents(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method_not_allowed' });
  let body;
  try {
    body = await readJson(req);
  } catch (err) {
    if (err && err.code === 'invalid_json') return send(res, 400, { error: 'invalid_input' });
    throw err;
  }
  const valid =
    body !== null && typeof body === 'object' && !Array.isArray(body) &&
    Object.keys(body).length === 1 && EVENT_NAMES.includes(body.name);
  if (!valid) return send(res, 400, { error: 'invalid_input' });
  if (!isConfigured()) return notConfigured(res);
  const { allowed } = await incrementCapped(
    `events-${dayKey()}`, loadConfig().EVENTS_DAILY_CAP, new Date(Date.now() + 48 * 3600 * 1000));
  if (!allowed) {
    log({ severity: 'WARN', route: '/api/events', outcome: 'rate_limited' });
    return send(res, 429, { error: 'rate_limited' });
  }
  await incrementDaily(body.name);
  res.writeHead(204);
  res.end();
}

module.exports = { handleEvents, EVENT_NAMES };
