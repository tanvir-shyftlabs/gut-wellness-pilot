// AI-Pilot [AAP-838]: POST /api/admin/consent/withdraw tests; transaction cases skip without the emulator
const test = require('node:test');
const assert = require('node:assert');
const { Readable } = require('node:stream');
const { handleAdminWithdraw } = require('../src/api/admin-withdraw');

const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const skip = !emulator && 'FIRESTORE_EMULATOR_HOST not set';
const ID = 'WR-' + '0123456789ABCDEFGHJKMNPQRS'.slice(0, 26);
const EMAIL = 'op@example.com';

let savedProject;
test.beforeEach(() => { savedProject = process.env.GCP_PROJECT; process.env.GCP_PROJECT = 'demo-gut-wellness'; });
test.afterEach(() => {
  if (savedProject === undefined) delete process.env.GCP_PROJECT;
  else process.env.GCP_PROJECT = savedProject;
});

async function call(body, { iap = async () => ({ email: EMAIL }), getDb, method = 'POST' } = {}) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]);
  req.method = method;
  req.headers = {};
  const res = { status: 0 };
  const out = {
    writeHead(s) { res.status = s; },
    end(b) { res.raw = b; res.body = b === undefined ? undefined : JSON.parse(b); },
  };
  let dbCalls = 0;
  await handleAdminWithdraw(req, out, { iap, getDb: () => { dbCalls++; return getDb(); } });
  return { ...res, dbCalls };
}
const fail = (status, code) => async () => { throw Object.assign(new Error(code), { status, code }); };
const db = () => require('../src/lib/firestore').getFirestore();

test('IAP errors map to 401/503 with no Firestore access', async () => {
  for (const [s, c] of [[401, 'unauthorized'], [503, 'not_configured']]) {
    const r = await call({ receiptId: ID }, { iap: fail(s, c), getDb: db });
    assert.strictEqual(r.status, s);
    assert.deepStrictEqual(r.body, { error: c });
    assert.strictEqual(r.dbCalls, 0);
  }
});

test('405 on GET', async () => {
  assert.strictEqual((await call(undefined, { method: 'GET', getDb: db })).status, 405);
});

test('bad input returns 400 invalid_input', async () => {
  for (const b of [{ receiptId: ID, withdrawnBy: 'x@y' }, { receiptId: 'WR-bad' }, 'not json', undefined, {}]) {
    const r = await call(b, { getDb: db });
    assert.strictEqual(r.status, 400, JSON.stringify(b));
    assert.deepStrictEqual(r.body, { error: 'invalid_input' });
    assert.strictEqual(r.dbCalls, 0);
  }
});

test('unknown id returns 404 not_found only', { skip }, async () => {
  const r = await call({ receiptId: 'WR-' + '7'.repeat(26) }, { getDb: db });
  assert.strictEqual(r.status, 404);
  assert.deepStrictEqual(r.body, { error: 'not_found' });
});

test('withdraws once, idempotent, field allowlist, log keys', { skip }, async () => {
  const id = 'WR-' + 'Z'.repeat(26);
  const ref = db().collection('consent_receipts').doc(id);
  const expireAt = new Date(Date.now() + 86400000);
  await ref.set({ receiptId: id, noticeVersion: '0.1.0-draft', acceptedAt: new Date(), status: 'accepted', expireAt });
  const lines = [];
  const orig = process.stdout.write;
  process.stdout.write = (c) => { lines.push(String(c)); return true; };
  let first, second;
  try {
    first = await call({ receiptId: id }, { getDb: db });
    second = await call({ receiptId: id }, { getDb: db });
  } finally {
    process.stdout.write = orig;
  }
  assert.strictEqual(first.status, 200);
  assert.strictEqual(first.body.alreadyWithdrawn, false);
  assert.strictEqual(second.status, 200);
  assert.strictEqual(second.body.alreadyWithdrawn, true);
  assert.strictEqual(second.body.withdrawnAt, first.body.withdrawnAt);
  const snap = (await ref.get()).data();
  assert.deepStrictEqual(Object.keys(snap).sort(), ['acceptedAt', 'expireAt', 'noticeVersion', 'receiptId', 'status', 'withdrawnAt', 'withdrawnBy']);
  assert.strictEqual(snap.status, 'withdrawn');
  assert.strictEqual(snap.withdrawnBy, EMAIL);
  assert.strictEqual(snap.expireAt.toDate().getTime(), expireAt.getTime());
  const allowed = ['severity', 'route', 'status', 'operator', 'outcome', 'receiptId'];
  assert.strictEqual(lines.length, 2);
  for (const l of lines) for (const k of Object.keys(JSON.parse(l))) assert.ok(allowed.includes(k), k);
});
