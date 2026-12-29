let client;

// AI-Pilot [AAP-819]: true when a project or the emulator is set
function isConfigured() {
  return Boolean(process.env.GCP_PROJECT || process.env.FIRESTORE_EMULATOR_HOST);
}

// AI-Pilot [AAP-819]: lazy cached client; SDK reads FIRESTORE_EMULATOR_HOST itself
function getFirestore() {
  if (!client) {
    if (!isConfigured()) throw Object.assign(new Error('Firestore not configured'), { code: 'not_configured' });
    const { Firestore } = require('@google-cloud/firestore');
    client = new Firestore({ projectId: process.env.GCP_PROJECT || undefined });
  }
  return client;
}

// AI-Pilot [AAP-819]: 503 reply for Firestore-backed routes when unconfigured
function notConfigured(res) {
  res.writeHead(503, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'not_configured' }));
}

module.exports = { getFirestore, isConfigured, notConfigured };
