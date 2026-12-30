// AI-Pilot [AAP-831]: GET /api/study/metrics handler and routing tests
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const { handleStudyMetrics } = require('../src/api/study-metrics');
const { fakeFirestore } = require('./fake-firestore');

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
  for (const k of ['APP_MODE', 'IAP_AUDIENCE', 'GCP_PROJECT', 'FIRESTORE_EMULATOR_HOST']) delete base[k];
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], { env: { ...base, ...env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/health`);
      return { child, url: `http://127.0.0.1:${port}/api/study/metrics` };
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  child.kill();
  throw new Error('server did not start');
}

async function call(url, { method = 'GET', iap = async () => ({ email: 'op@example.com' }), db = fakeFirestore() } = {}) {
  const res = { status: 0, headers: {}, body: undefined };
  const out = {
    writeHead(status, headers) { res.status = status; res.headers = headers || {}; },
    end(b) { res.body = b === undefined ? undefined : JSON.parse(b); },
  };
  let dbCalls = 0;
  await handleStudyMetrics({ method, url, headers: {} }, out, { iap, getDb: () => { dbCalls++; return db; } });
  return { ...res, dbCalls };
}

const fail = (status, code) => async () => { throw Object.assign(new Error(code), { status, code }); };

let savedProject;
test.beforeEach(() => { savedProject = process.env.GCP_PROJECT; process.env.GCP_PROJECT = 'demo-gut-wellness'; });
test.afterEach(() => {
  if (savedProject === undefined) delete process.env.GCP_PROJECT;
  else process.env.GCP_PROJECT = savedProject;
});

test('IAP errors map to 401/503 with the code and no Firestore read', async () => {
  for (const [status, code] of [[401, 'unauthorized'], [503, 'not_configured']]) {
    const r = await call('/api/study/metrics', { iap: fail(status, code) });
    assert.strictEqual(r.status, status);
    assert.deepStrictEqual(r.body, { error: code });
    assert.strictEqual(r.dbCalls, 0);
  }
});

test('unexpected IAP errors propagate', async () => {
  await assert.rejects(call('/api/study/metrics', { iap: async () => { throw new Error('boom'); } }), /boom/);
});

test('405 on non-GET', async () => {
  assert.strictEqual((await call('/api/study/metrics', { method: 'POST' })).status, 405);
});

test('400 invalid_input for days outside 1-90 or non-integer, before any read', async () => {
  for (const d of ['91', '0', 'abc', '1.5', '-1', '', '1e1', ' 5', '0x10']) {
    const r = await call(`/api/study/metrics?days=${encodeURIComponent(d)}`);
    assert.strictEqual(r.status, 400, d);
    assert.deepStrictEqual(r.body, { error: 'invalid_input' }, d);
    assert.strictEqual(r.dbCalls, 0, d);
  }
});

test('503 not_configured without Firestore', async () => {
  delete process.env.GCP_PROJECT;
  const saved = process.env.FIRESTORE_EMULATOR_HOST;
  delete process.env.FIRESTORE_EMULATOR_HOST;
  try {
    const r = await call('/api/study/metrics');
    assert.strictEqual(r.status, 503);
    assert.deepStrictEqual(r.body, { error: 'not_configured' });
  } finally {
    if (saved) process.env.FIRESTORE_EMULATOR_HOST = saved;
  }
});

test('200 body has exactly the contract keys; default 30 days', async () => {
  const r = await call('/api/study/metrics');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.headers['Content-Type'], 'application/json');
  assert.deepStrictEqual(Object.keys(r.body), ['asOf', 'timeZone', 'unauthenticatedPilotData', 'days', 'completionRate', 'reportDurationBuckets', 'errorRate', 'consent', 'ratings', 'gates']);
  assert.strictEqual(r.body.timeZone, 'Asia/Kolkata');
  assert.strictEqual(r.body.unauthenticatedPilotData, true);
  assert.ok(!Number.isNaN(Date.parse(r.body.asOf)));
  assert.strictEqual(r.body.days.length, 30);
  assert.strictEqual((await call('/api/study/metrics?days=90')).body.days.length, 90);
  assert.strictEqual((await call('/api/study/metrics?days=1')).body.days.length, 1);
});

test('study mode: no IAP header is 401, unset IAP_AUDIENCE is 503', async () => {
  const s = await start({ APP_MODE: 'study', IAP_AUDIENCE: '/projects/1/global/backendServices/2' });
  try {
    const res = await fetch(s.url);
    assert.strictEqual(res.status, 401);
    assert.deepStrictEqual(await res.json(), { error: 'unauthorized' });
  } finally {
    s.child.kill();
  }
  const u = await start({ APP_MODE: 'study' });
  try {
    const res = await fetch(`${u.url}?days=91`);
    assert.strictEqual(res.status, 503);
    assert.deepStrictEqual(await res.json(), { error: 'not_configured' });
  } finally {
    u.child.kill();
  }
});

test('participant mode: route is 404', async () => {
  const s = await start({ APP_MODE: 'participant', IAP_AUDIENCE: '/projects/1/global/backendServices/2' });
  try {
    assert.strictEqual((await fetch(s.url)).status, 404);
  } finally {
    s.child.kill();
  }
});
