const { z } = require('zod');
const { requireIap } = require('../lib/iap');
const { readJson } = require('../lib/body');
const { log } = require('../lib/logger');
const { getFirestore, isConfigured, notConfigured } = require('../lib/firestore');

const ROUTE = '/api/admin/consent/withdraw';
const bodySchema = z.strictObject({ receiptId: z.string().regex(/^WR-[0-9A-HJKMNP-TV-Z]{26}$/) });

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

const iso = (ts) => (ts && typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts)).toISOString();

// AI-Pilot [AAP-838]: IAP-gated idempotent withdrawal; 405 -> 401/503 -> 503 -> 400 -> txn -> 404/200
async function handleAdminWithdraw(req, res, { iap = requireIap, getDb = getFirestore } = {}) {
  if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
  let email;
  try {
    ({ email } = await iap(req));
  } catch (err) {
    if (err && (err.status === 401 || err.status === 503)) return reply(res, err.status, { error: err.code });
    throw err;
  }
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
  const { receiptId } = parsed.data;

  const { FieldValue } = require('@google-cloud/firestore');
  const db = getDb();
  const ref = db.collection('consent_receipts').doc(receiptId);
  // read before write; no side effects inside, Firestore may retry the callback
  const outcome = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { outcome: 'not_found' };
    const data = snap.data();
    if (data.status === 'withdrawn') return { outcome: 'already_withdrawn', withdrawnAt: data.withdrawnAt };
    tx.update(ref, { status: 'withdrawn', withdrawnAt: FieldValue.serverTimestamp(), withdrawnBy: email });
    return { outcome: 'withdrawn' };
  });

  const base = { route: ROUTE, operator: email, receiptId };
  if (outcome.outcome === 'not_found') {
    log({ severity: 'INFO', ...base, status: 404, outcome: 'not_found' });
    return reply(res, 404, { error: 'not_found' });
  }
  let withdrawnAt = outcome.withdrawnAt;
  if (outcome.outcome === 'withdrawn') withdrawnAt = (await ref.get()).get('withdrawnAt');
  log({ severity: 'INFO', ...base, status: 200, outcome: outcome.outcome });
  return reply(res, 200, {
    receiptId,
    status: 'withdrawn',
    withdrawnAt: withdrawnAt ? iso(withdrawnAt) : new Date().toISOString(),
    alreadyWithdrawn: outcome.outcome === 'already_withdrawn',
  });
}

module.exports = { handleAdminWithdraw };
