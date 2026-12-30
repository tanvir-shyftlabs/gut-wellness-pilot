// AI-Pilot [AAP-816]: smoke test that the server boots and answers /api/health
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

test('GET /api/health returns 200 ok', async () => {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], {
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore',
  });
  try {
    let res;
    for (let i = 0; i < 50 && !res; i++) {
      try {
        res = await fetch(`http://127.0.0.1:${port}/api/health`);
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    assert.ok(res, 'server did not start');
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { status: 'ok' });
  } finally {
    child.kill();
  }
});

// AI-Pilot [AAP-822]: spawned-server checks for APP_MODE gating
async function startMode(appMode) {
  const port = await freePort();
  const env = { ...process.env, PORT: String(port) };
  delete env.APP_MODE;
  if (appMode !== undefined) env.APP_MODE = appMode;
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/health`);
      return { port, child };
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  child.kill();
  throw new Error('server did not start');
}

test('APP_MODE=admin: GET / is 404 with empty body', async () => {
  const { port, child } = await startMode('admin');
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.strictEqual(res.status, 404);
    assert.strictEqual(await res.text(), '');
  } finally {
    child.kill();
  }
});

test('APP_MODE unset: GET /study is 404 empty, /health is 200', async () => {
  const { port, child } = await startMode(undefined);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/study`);
    assert.strictEqual(res.status, 404);
    assert.strictEqual(await res.text(), '');
    assert.strictEqual((await fetch(`http://127.0.0.1:${port}/health`)).status, 200);
  } finally {
    child.kill();
  }
});

test('APP_MODE=bogus: exits non-zero and logs invalid_app_mode', async () => {
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], {
    env: { ...process.env, PORT: String(await freePort()), APP_MODE: 'bogus' },
  });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  const code = await new Promise((r) => child.on('exit', r));
  assert.notStrictEqual(code, 0);
  assert.match(out, /"errorCode":"invalid_app_mode"/);
});
