// AI-Pilot [AAP-832]: GET /api/config tests; no Firestore needed
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');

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
  for (const k of ['REAL_USER_TESTING_ENABLED', 'SYNTHETIC_MODE', 'PRIVACY_CONTACT_EMAIL', 'APP_MODE']) delete base[k];
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], { env: { ...base, ...env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/api/health`);
      return { child, url: `http://127.0.0.1:${port}/api/config` };
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  child.kill();
  throw new Error('server did not start');
}

async function getConfig(env) {
  const s = await start(env);
  try {
    const res = await fetch(s.url);
    return { status: res.status, body: await res.json() };
  } finally {
    s.child.kill();
  }
}

test('defaults: pilot closed, not synthetic, no contact email', async () => {
  const { status, body } = await getConfig({});
  assert.strictEqual(status, 200);
  assert.deepStrictEqual(body, { pilotOpen: false, synthetic: false, noticeVersion: '0.1.0-draft', privacyContactEmail: null });
});

test('pilotOpen stays false with REAL_USER_TESTING_ENABLED while gates are pending', async () => {
  const { body } = await getConfig({ REAL_USER_TESTING_ENABLED: 'true' });
  assert.strictEqual(body.pilotOpen, false);
});

test('synthetic and privacyContactEmail reflect env', async () => {
  const { body } = await getConfig({ SYNTHETIC_MODE: 'true', PRIVACY_CONTACT_EMAIL: 'privacy@example.org' });
  assert.strictEqual(body.synthetic, true);
  assert.strictEqual(body.privacyContactEmail, 'privacy@example.org');
});

test('405 on POST', async () => {
  const s = await start({});
  try {
    const res = await fetch(s.url, { method: 'POST' });
    assert.strictEqual(res.status, 405);
  } finally {
    s.child.kill();
  }
});
