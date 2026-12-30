// AI-Pilot [AAP-837]: per-IP limit against the Firestore emulator (skipped without it)
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');

const skip = !process.env.FIRESTORE_EMULATOR_HOST && 'FIRESTORE_EMULATOR_HOST not set';
if (!skip) process.env.GCP_PROJECT = 'demo-gut-wellness';
const { reserveIpSlot } = require('../src/lib/ip-limit');

const SECRET = 'test-secret-' + crypto.randomUUID();
const on = { IP_RATE_LIMIT_ENABLED: true, REPORT_IP_PER_MIN: 10 };
const reqFor = (xff) => ({ headers: xff === undefined ? {} : { 'x-forwarded-for': xff } });
const randIp = () => `203.0.113.${crypto.randomInt(256)}-${crypto.randomUUID()}`;
const docId = (ip) => `ip-${crypto.createHmac('sha256', SECRET).update(ip).digest('hex')}`;
const col = () => require('../src/lib/firestore').getFirestore().collection('rate_limits');

function capture(fn) {
  const orig = process.stdout.write;
  let out = '';
  process.stdout.write = (c) => ((out += c), true);
  return fn().then(
    (v) => ((process.stdout.write = orig), { v, out }),
    (e) => ((process.stdout.write = orig), Promise.reject(e)),
  );
}

test.beforeEach(() => {
  process.env.IP_HASH_SECRET = SECRET;
});
test.after(() => {
  delete process.env.IP_HASH_SECRET;
});

test('flag off: allowed, no ip doc written', { skip }, async () => {
  const ip = randIp();
  assert.deepStrictEqual(await reserveIpSlot(reqFor(ip), { IP_RATE_LIMIT_ENABLED: false, REPORT_IP_PER_MIN: 10 }), { allowed: true });
  assert.strictEqual((await col().doc(docId(ip)).get()).exists, false);
});

test('allows 10 and denies the 11th; doc holds no raw IP and stdout has none', { skip }, async () => {
  const ip = randIp();
  const { out } = await capture(async () => {
    for (let i = 0; i < 10; i++) assert.deepStrictEqual(await reserveIpSlot(reqFor(ip), on), { allowed: true });
    assert.deepStrictEqual(await reserveIpSlot(reqFor(ip), on), { allowed: false });
  });
  assert.ok(!out.includes(ip));
  const doc = await col().doc(docId(ip)).get();
  assert.strictEqual(doc.get('count'), 10);
  assert.ok(!JSON.stringify(doc.data()).includes(ip));
  assert.ok(!doc.id.includes(ip));
});

test('window older than 2 minutes is fresh', { skip }, async () => {
  const ip = randIp();
  await col().doc(docId(ip)).set({ count: 99, windowStart: new Date(Date.now() - 3 * 60 * 1000), expireAt: new Date(Date.now() - 60 * 1000) });
  assert.deepStrictEqual(await reserveIpSlot(reqFor(ip), on), { allowed: true });
  assert.strictEqual((await col().doc(docId(ip)).get()).get('count'), 1);
});

test('only the first x-forwarded-for hop is used', { skip }, async () => {
  const a = randIp();
  await reserveIpSlot(reqFor(`${a}, 10.0.0.1`), { ...on, REPORT_IP_PER_MIN: 1 });
  assert.deepStrictEqual(await reserveIpSlot(reqFor(`${a}, 10.0.0.2`), { ...on, REPORT_IP_PER_MIN: 1 }), { allowed: false });
});

test('flag on without secret: allowed and ip_limit_misconfigured logged', { skip }, async () => {
  delete process.env.IP_HASH_SECRET;
  const ip = randIp();
  const { v, out } = await capture(() => reserveIpSlot(reqFor(ip), on));
  assert.deepStrictEqual(v, { allowed: true });
  assert.match(out, /ip_limit_misconfigured/);
  assert.ok(!out.includes(ip));
});

test('missing x-forwarded-for: allowed, nothing written', { skip }, async () => {
  const before = (await col().get()).size;
  assert.deepStrictEqual(await reserveIpSlot(reqFor(undefined), on), { allowed: true });
  assert.deepStrictEqual(await reserveIpSlot(reqFor(''), on), { allowed: true });
  assert.strictEqual((await col().get()).size, before);
});
