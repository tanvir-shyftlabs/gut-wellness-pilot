// AI-Pilot [AAP-825]: POST /api/events; Firestore-backed cases skipped without the emulator
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');

const noEmulator = !process.env.FIRESTORE_EMULATOR_HOST && 'FIRESTORE_EMULATOR_HOST not set';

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

async function withServer(env, fn) {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], {
    env: { ...process.env, PORT: String(port), ...env }, stdio: 'ignore',
  });
  try {
    for (let i = 0; i < 50; i++) {
      try {
        await fetch(`http://127.0.0.1:${port}/api/health`);
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    await fn((body, init = {}) =>
      fetch(`http://127.0.0.1:${port}/api/events`, { method: 'POST', body, ...init }));
  } finally {
    child.kill();
  }
}

const bad = [
  ['unknown name', '{"name":"nope"}'],
  ['extra field', '{"name":"started","sessionId":"x"}'],
  ['invalid json', '{'],
  ['empty body', ''],
  ['array body', '[]'],
  ['null body', 'null'],
];

test('invalid bodies return 400 invalid_input', async () => {
  await withServer({}, async (post) => {
    for (const [label, body] of bad) {
      const res = await post(body);
      assert.strictEqual(res.status, 400, label);
      assert.deepStrictEqual(await res.json(), { error: 'invalid_input' }, label);
    }
  });
});

test('GET returns 405', async () => {
  await withServer({}, async (post) => {
    assert.strictEqual((await post(undefined, { method: 'GET' })).status, 405);
  });
});

test('valid body without Firestore config returns 503', { skip: !noEmulator && 'emulator is set' }, async () => {
  await withServer({ GCP_PROJECT: '', FIRESTORE_EMULATOR_HOST: '' }, async (post) => {
    const res = await post('{"name":"started"}');
    assert.strictEqual(res.status, 503);
    assert.deepStrictEqual(await res.json(), { error: 'not_configured' });
  });
});

test('204 increments daily_metrics, then 429 past the cap', { skip: noEmulator }, async () => {
  process.env.GCP_PROJECT = process.env.GCP_PROJECT || 'demo-gut-wellness';
  const { getFirestore } = require('../src/lib/firestore');
  const { dayKey } = require('../src/lib/day');
  const db = getFirestore();
  await db.collection('rate_limits').doc(`events-${dayKey()}`).delete();
  const ref = db.collection('daily_metrics').doc(dayKey());
  const before = (await ref.get()).get('started') || 0;
  await withServer({ EVENTS_DAILY_CAP: '1', GCP_PROJECT: process.env.GCP_PROJECT }, async (post) => {
    assert.strictEqual((await post('{"name":"started"}')).status, 204);
    assert.strictEqual((await ref.get()).get('started'), before + 1);
    const res = await post('{"name":"started"}');
    assert.strictEqual(res.status, 429);
    assert.deepStrictEqual(await res.json(), { error: 'rate_limited' });
  });
  await db.terminate();
});
