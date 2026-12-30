const { z } = require('zod');
const { loadConfig } = require('../lib/config');
const { readJson } = require('../lib/body');
const { getFirestore, isConfigured, notConfigured } = require('../lib/firestore');
const { incrementCapped, incrementDaily } = require('../lib/counters');
const { dayKey } = require('../lib/day');
const { NOTICE_VERSION } = require('../lib/consent-content');
const { newReceiptId } = require('../lib/receipt');

// AI-Pilot [AAP-832]: strict body; only the current notice version and an explicit 18+ tick
const bodySchema = z.strictObject({
  noticeVersion: z.literal(NOTICE_VERSION),
  ageConfirmed: z.literal(true),
});

// gRPC status code for ALREADY_EXISTS
const ALREADY_EXISTS = 6;

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

// AI-Pilot [AAP-832]: anonymous six-field receipt; never spread the body or store request metadata
async function writeReceipt(noticeVersion, expireAt) {
  const { FieldValue } = require('@google-cloud/firestore');
  const receiptId = newReceiptId();
  await getFirestore().collection('consent_receipts').doc(receiptId).create({
    receiptId,
    noticeVersion,
    acceptedAt: FieldValue.serverTimestamp(),
    status: 'accepted',
    expireAt,
  });
  return receiptId;
}

// AI-Pilot [AAP-832]: POST /api/consent; 503 -> 400 -> 429 -> write -> 201 {receiptId}
async function handleConsent(req, res) {
  if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
  const config = loadConfig();
  if (!config.REAL_USER_TESTING_ENABLED && !config.SYNTHETIC_MODE) return reply(res, 503, { error: 'pilot_closed' });
  if (!isConfigured()) return notConfigured(res);

  let body;
  try {
    body = await readJson(req);
  } catch (err) {
    if (err && err.code === 'invalid_json') return reply(res, 400, { error: 'invalid_input' });
    throw err;
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return reply(res, 400, { error: 'invalid_input' });

  const now = new Date();
  const capExpireAt = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  const cap = await incrementCapped(`consent-${dayKey()}`, config.CONSENT_DAILY_CAP, capExpireAt);
  if (!cap.allowed) {
    await incrementDaily('cap_hits_global');
    return reply(res, 429, { error: 'rate_limited' });
  }

  const expireAt = new Date(now);
  expireAt.setMonth(expireAt.getMonth() + config.CONSENT_RETENTION_MONTHS);

  let receiptId;
  try {
    receiptId = await writeReceipt(parsed.data.noticeVersion, expireAt);
  } catch (err) {
    // a 128-bit collision is near impossible; regenerate once, otherwise the global handler returns 500
    if (!err || err.code !== ALREADY_EXISTS) throw err;
    receiptId = await writeReceipt(parsed.data.noticeVersion, expireAt);
  }
  return reply(res, 201, { receiptId });
}

module.exports = { handleConsent };
