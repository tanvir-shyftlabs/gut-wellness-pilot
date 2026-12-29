// AI-Pilot [AAP-819]: /health answers with only MONGODB_URI and REDIS_URL set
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

test('GET /health returns 200 ok with minimal env', async () => {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], {
    env: { PATH: process.env.PATH, PORT: String(port), MONGODB_URI: 'mongodb://localhost/db', REDIS_URL: 'redis://localhost' },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  let stdout = '';
  child.stdout.on('data', (c) => (stdout += c));
  try {
    let res;
    for (let i = 0; i < 50 && !res; i++) {
      try {
        res = await fetch(`http://127.0.0.1:${port}/health?token=abc`);
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    assert.ok(res, 'server did not start');
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { status: 'ok' });
    await new Promise((r) => setTimeout(r, 100));
    const lines = stdout.trim().split('\n').map((l) => JSON.parse(l));
    assert.ok(lines.some((l) => l.outcome === 'listening'));
    const reqLog = lines.find((l) => l.route === '/health');
    assert.ok(reqLog, 'request was not logged');
    assert.strictEqual(reqLog.status, 200);
    assert.ok(!stdout.includes('token'));
  } finally {
    child.kill();
  }
});
