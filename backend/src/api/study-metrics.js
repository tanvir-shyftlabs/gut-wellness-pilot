const { requireIap } = require('../lib/iap');
const { getFirestore, isConfigured, notConfigured } = require('../lib/firestore');
const { buildMetrics } = require('../lib/aggregate');

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

// AI-Pilot [AAP-831]: IAP-gated read-only GET /api/study/metrics; 405 -> 401/503 -> 400 -> 503 -> 200
async function handleStudyMetrics(req, res, { iap = requireIap, getDb = getFirestore } = {}) {
  if (req.method !== 'GET') return reply(res, 405, { error: 'Method not allowed' });
  try {
    await iap(req);
  } catch (err) {
    if (err && (err.status === 401 || err.status === 503)) return reply(res, err.status, { error: err.code });
    throw err;
  }

  const raw = new URL(req.url, 'http://localhost').searchParams.get('days');
  const days = raw === null ? 30 : /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!(days >= 1 && days <= 90)) return reply(res, 400, { error: 'invalid_input' });
  if (!isConfigured()) return notConfigured(res);

  const metrics = await buildMetrics(getDb(), days);
  return reply(res, 200, { asOf: new Date().toISOString(), timeZone: 'Asia/Kolkata', unauthenticatedPilotData: true, ...metrics });
}

module.exports = { handleStudyMetrics };
