// AI-Pilot [AAP-832]: /api/consent tests; Firestore-backed cases skip without the emulator
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');

const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const skip = !emulator && 'FIRESTORE_EMULATOR_HOST not set';

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });
}

async function start(env) {
  const port = await freePort();
  const base = { ...process.env, PORT: String(port) };
  for (const k of ['REAL_USER_TESTING_ENABLED', 'SYNTHETIC_MODE', 'CONSENT_DAILY_CAP', 'CONSENT_RETENTION_MONTHS', 'GCP_PROJECT', 'FIRESTORE_EMULATOR_HOST', 'APP_MODE']) delete base[k];
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], { env: { ...base, ...env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/api/health`);
      return { child, url: `http://127.0.0.1:${port}/api/consent` };
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  child.kill();
  throw new Error('server did not start');
}

const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
const valid = JSON.stringify({ noticeVersion: '0.1.0-draft', ageConfirmed: true });
const synthetic = { SYNTHETIC_MODE: 'true', GCP_PROJECT: 'demo-gut-wellness', ...(emulator ? { FIRESTORE_EMULATOR_HOST: emulator } : {}) };

test('405 on GET', async () => {
  const s = await start(synthetic);
  try {
    assert.strictEqual((await fetch(s.url)).status, 405);
  } finally {
    s.child.kill();
  }
});

test('503 pilot_closed when neither flag is set', async () => {
  const s = await start({ GCP_PROJECT: 'demo-gut-wellness' });
  try {
    const res = await post(s.url, valid);
    assert.strictEqual(res.status, 503);
    assert.deepStrictEqual(await res.json(), { error: 'pilot_closed' });
  } finally {
    s.child.kill();
  }
});

test('503 not_configured without Firestore', async () => {
  const s = await start({ SYNTHETIC_MODE: 'true' });
  try {
    const res = await post(s.url, valid);
    assert.strictEqual(res.status, 503);
    assert.deepStrictEqual(await res.json(), { error: 'not_configured' });
  } finally {
    s.child.kill();
  }
});

test('400 invalid_input for bad bodies', async () => {
  // validation runs before any Firestore call, so a bogus project id is enough
  const s = await start({ SYNTHETIC_MODE: 'true', GCP_PROJECT: 'demo-gut-wellness' });
  try {
    const bodies = [
      '{"noticeVersion":"0.0.1","ageConfirmed":true}', '{"noticeVersion":"0.1.0-draft"}',
      '{"noticeVersion":"0.1.0-draft","ageConfirmed":false}', '{"noticeVersion":"0.1.0-draft","ageConfirmed":"true"}',
      '{"noticeVersion":"0.1.0-draft","ageConfirmed":true,"sessionId":"x"}', '{bad json', '', '[]',
    ];
    for (const b of bodies) {
      const res = await post(s.url, b);
      assert.strictEqual(res.status, 400, b);
      assert.deepStrictEqual(await res.json(), { error: 'invalid_input' }, b);
    }
  } finally {
    s.child.kill();
  }
});

test('201 stores exactly the six allowlisted fields, expireAt 12 months after acceptedAt', { skip }, async () => {
  process.env.GCP_PROJECT = process.env.GCP_PROJECT || 'demo-gut-wellness';
  const { getFirestore } = require('../src/lib/firestore');
  const { dayKey } = require('../src/lib/day');
  await getFirestore().collection('rate_limits').doc(`consent-${dayKey()}`).delete();
  const s = await start(synthetic);
  try {
    const res = await post(s.url, valid);
    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.deepStrictEqual(Object.keys(body), ['receiptId']);
    assert.match(body.receiptId, /^WR-[0-9A-HJKMNP-TV-Z]{26}$/);
    const doc = (await getFirestore().collection('consent_receipts').doc(body.receiptId).get()).data();
    assert.deepStrictEqual(Object.keys(doc).sort(), ['acceptedAt', 'expireAt', 'noticeVersion', 'receiptId', 'status']);
    assert.strictEqual(doc.receiptId, body.receiptId);
    assert.strictEqual(doc.noticeVersion, '0.1.0-draft');
    assert.strictEqual(doc.status, 'accepted');
    const expected = doc.acceptedAt.toDate();
    expected.setMonth(expected.getMonth() + 12);
    assert.ok(Math.abs(doc.expireAt.toDate().getTime() - expected.getTime()) < 60 * 1000);
  } finally {
    s.child.kill();
  }
});

test('429 rate_limited once CONSENT_DAILY_CAP is reached', { skip }, async () => {
  process.env.GCP_PROJECT = process.env.GCP_PROJECT || 'demo-gut-wellness';
  const { getFirestore } = require('../src/lib/firestore');
  const { dayKey } = require('../src/lib/day');
  await getFirestore().collection('rate_limits').doc(`consent-${dayKey()}`).delete();
  const s = await start({ ...synthetic, CONSENT_DAILY_CAP: '1' });
  try {
    assert.strictEqual((await post(s.url, valid)).status, 201);
    const res = await post(s.url, valid);
    assert.strictEqual(res.status, 429);
    assert.deepStrictEqual(await res.json(), { error: 'rate_limited' });
  } finally {
    s.child.kill();
  }
});
