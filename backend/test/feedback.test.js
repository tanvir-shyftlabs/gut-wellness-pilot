// AI-Pilot [AAP-826]: /api/feedback tests; Firestore-backed cases skip without the emulator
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
  for (const k of ['REAL_USER_TESTING_ENABLED', 'SYNTHETIC_MODE', 'FEEDBACK_DAILY_CAP', 'GCP_PROJECT', 'FIRESTORE_EMULATOR_HOST']) delete base[k];
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], { env: { ...base, ...env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/api/health`);
      return { child, url: `http://127.0.0.1:${port}/api/feedback` };
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  child.kill();
  throw new Error('server did not start');
}

const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
const open = { REAL_USER_TESTING_ENABLED: 'true', GCP_PROJECT: 'demo-gut-wellness', ...(emulator ? { FIRESTORE_EMULATOR_HOST: emulator } : {}) };

test('405 on GET', async () => {
  const s = await start(open);
  try {
    assert.strictEqual((await fetch(s.url)).status, 405);
  } finally {
    s.child.kill();
  }
});

test('503 pilot_closed when neither flag is set', async () => {
  const s = await start({ GCP_PROJECT: 'demo-gut-wellness' });
  try {
    const res = await post(s.url, JSON.stringify({ ratings: { satisfaction: 5 } }));
    assert.strictEqual(res.status, 503);
    assert.deepStrictEqual(await res.json(), { error: 'pilot_closed' });
  } finally {
    s.child.kill();
  }
});

test('503 not_configured without Firestore', async () => {
  const s = await start({ REAL_USER_TESTING_ENABLED: 'true' });
  try {
    const res = await post(s.url, JSON.stringify({ ratings: { satisfaction: 5 } }));
    assert.strictEqual(res.status, 503);
    assert.deepStrictEqual(await res.json(), { error: 'not_configured' });
  } finally {
    s.child.kill();
  }
});

test('400 invalid_input for bad bodies', async () => {
  // validation runs before any Firestore call, so a bogus project id is enough
  const s = await start({ REAL_USER_TESTING_ENABLED: 'true', GCP_PROJECT: 'demo-gut-wellness' });
  try {
    const bodies = [
      '{"ratings":{"q1":6}}', '6', '{"ratings":{"satisfaction":6}}', '{"ratings":{"satisfaction":0}}',
      '{"ratings":{"satisfaction":2.5}}', '{"ratings":{"nope":3}}', '{"ratings":{}}',
      '{"ratings":{"satisfaction":3},"comment":"hi"}', '{bad json', '',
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

test('204 stores exactly day, contentVersion, ratings', { skip }, async () => {
  const s = await start(open);
  try {
    const res = await post(s.url, JSON.stringify({ ratings: { satisfaction: 5 } }));
    assert.strictEqual(res.status, 204);
    process.env.GCP_PROJECT = process.env.GCP_PROJECT || 'demo-gut-wellness';
    const { getFirestore } = require('../src/lib/firestore');
    const snap = await getFirestore().collection('feedback').where('ratings.satisfaction', '==', 5).limit(1).get();
    assert.ok(!snap.empty);
    assert.deepStrictEqual(Object.keys(snap.docs[0].data()).sort(), ['contentVersion', 'day', 'ratings']);
  } finally {
    s.child.kill();
  }
});

test('429 once FEEDBACK_DAILY_CAP is reached', { skip }, async () => {
  const s = await start({ ...open, FEEDBACK_DAILY_CAP: '2' });
  try {
    const { getFirestore } = require('../src/lib/firestore');
    process.env.GCP_PROJECT = process.env.GCP_PROJECT || 'demo-gut-wellness';
    const { dayKey } = require('../src/lib/day');
    await getFirestore().collection('rate_limits').doc(`feedback-${dayKey()}`).delete();
    const body = JSON.stringify({ ratings: { ease: 3 } });
    assert.strictEqual((await post(s.url, body)).status, 204);
    assert.strictEqual((await post(s.url, body)).status, 204);
    const res = await post(s.url, body);
    assert.strictEqual(res.status, 429);
    assert.deepStrictEqual(await res.json(), { error: 'feedback_cap_reached' });
  } finally {
    s.child.kill();
  }
});

test.after(async () => {
  if (process.env.GCP_PROJECT || emulator) {
    try {
      await require('../src/lib/firestore').getFirestore().terminate();
    } catch {}
  }
});
