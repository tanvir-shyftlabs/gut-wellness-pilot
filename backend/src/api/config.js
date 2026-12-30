const { loadConfig } = require('../lib/config');
const { launchGates } = require('../lib/launch-gates');
const { NOTICE_VERSION } = require('../lib/consent-content');

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

// AI-Pilot [AAP-832]: public GET /api/config; pilot open only when every gate is approved
function handleConfig(req, res) {
  if (req.method !== 'GET') return reply(res, 405, { error: 'Method not allowed' });
  const config = loadConfig();
  return reply(res, 200, {
    pilotOpen: config.REAL_USER_TESTING_ENABLED && launchGates.every((g) => g.status === 'approved'),
    synthetic: config.SYNTHETIC_MODE,
    noticeVersion: NOTICE_VERSION,
    privacyContactEmail: config.PRIVACY_CONTACT_EMAIL ?? null,
  });
}

module.exports = { handleConfig };
