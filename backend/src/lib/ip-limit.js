const crypto = require('node:crypto');
const { getFirestore } = require('./firestore');
const { log } = require('./logger');

const WINDOW_MS = 2 * 60 * 1000;
const ALLOWED = { allowed: true };

// AI-Pilot [AAP-837]: flag-gated per-IP window limit; IP only ever stored as an HMAC digest
async function reserveIpSlot(req, config, now = new Date()) {
  if (!config.IP_RATE_LIMIT_ENABLED) return ALLOWED;
  const secret = process.env.IP_HASH_SECRET;
  if (!secret) {
    log({ severity: 'ERROR', route: '/api/report', method: 'POST', errorCode: 'ip_limit_misconfigured' });
    return ALLOWED;
  }
  // first hop is the client address Cloud Run records; the socket address is the proxy
  const header = req.headers['x-forwarded-for'];
  const ip = (Array.isArray(header) ? header[0] : header || '').split(',')[0].trim();
  if (!ip) return ALLOWED;

  const key = crypto.createHmac('sha256', secret).update(ip).digest('hex');
  const db = getFirestore();
  const ref = db.collection('rate_limits').doc(`ip-${key}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const start = snap.exists && snap.get('windowStart');
    const startMs = start && typeof start.toMillis === 'function' ? start.toMillis() : start instanceof Date ? start.getTime() : NaN;
    if (!snap.exists || !(now.getTime() - startMs < WINDOW_MS)) {
      tx.set(ref, { count: 1, windowStart: now, expireAt: new Date(now.getTime() + WINDOW_MS) });
      return ALLOWED;
    }
    const count = snap.get('count') || 0;
    if (count >= config.REPORT_IP_PER_MIN) return { allowed: false };
    tx.update(ref, { count: count + 1 });
    return ALLOWED;
  });
}

module.exports = { reserveIpSlot };
