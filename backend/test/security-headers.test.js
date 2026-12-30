// AI-Pilot [AAP-823]: security headers on three routes, no-store on /api, inline script hashing
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const { inlineScriptHashes, applySecurityHeaders } = require('../src/lib/security-headers');

const HEADERS = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};
const CSP_REST =
  "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' data:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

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

async function withServer(fn) {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], {
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore',
  });
  try {
    let up;
    for (let i = 0; i < 50 && !up; i++) {
      try {
        up = await fetch(`http://127.0.0.1:${port}/health`);
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    assert.ok(up, 'server did not start');
    await fn((p) => fetch(`http://127.0.0.1:${port}${p}`));
  } finally {
    child.kill();
  }
}

test('GET /, /api/health and /health carry every security header', async () => {
  await withServer(async (get) => {
    for (const route of ['/', '/api/health', '/health']) {
      const res = await get(route);
      for (const [name, value] of Object.entries(HEADERS)) {
        assert.strictEqual(res.headers.get(name), value, `${name} on ${route}`);
      }
      const csp = res.headers.get('content-security-policy');
      assert.match(csp, /^default-src 'self'; script-src 'self' 'wasm-unsafe-eval'( 'sha256-[A-Za-z0-9+/=]+')*; /, `csp on ${route}`);
      assert.ok(csp.endsWith(CSP_REST), `csp tail on ${route}`);
      assert.ok(!/script-src[^;]*'unsafe-(eval|inline)'/.test(csp), `no unsafe script-src on ${route}`);
      assert.ok(csp.includes("'wasm-unsafe-eval'"), `wasm-unsafe-eval on ${route}`);
      // AI-Pilot [AAP-844]: data: only on connect-src (PDF wasm) and img-src, never on script-src
      assert.ok(csp.includes("connect-src 'self' data:;"), `connect-src data: on ${route}`);
      assert.ok(!/(default|script)-src[^;]*data:/.test(csp), `no data: on script-src on ${route}`);
    }
  });
});

test('/api/* responses are no-store, /health is not', async () => {
  await withServer(async (get) => {
    assert.strictEqual((await get('/api/health')).headers.get('cache-control'), 'no-store');
    const missing = await get('/api/nope');
    assert.strictEqual(missing.status, 404);
    assert.strictEqual(missing.headers.get('cache-control'), 'no-store');
    // AI-Pilot [AAP-823]: APP_MODE guard 404s on /api/* are no-store too
    const blocked = await get('/api/admin/consent/withdraw');
    assert.strictEqual(blocked.status, 404);
    assert.strictEqual(blocked.headers.get('cache-control'), 'no-store');
    assert.strictEqual(blocked.headers.get('x-content-type-options'), 'nosniff');
    assert.notStrictEqual((await get('/health')).headers.get('cache-control'), 'no-store');
  });
});

test('inlineScriptHashes hashes only executable inline scripts', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'csp-'));
  try {
    const body = ' self.__next_f.push([1,"x"]) ';
    fs.mkdirSync(path.join(dir, 'welcome'));
    fs.writeFileSync(
      path.join(dir, 'welcome', 'index.html'),
      `<html><script src="/_next/a.js"></script><script type="application/json">{"a":1}</script><script>${body}</script></html>`,
    );
    const expected = `'sha256-${crypto.createHash('sha256').update(body).digest('base64')}'`;
    assert.deepStrictEqual(inlineScriptHashes(dir), [expected]);

    const headers = {};
    applySecurityHeaders({ setHeader: (k, v) => (headers[k] = v) }, [expected]);
    assert.ok(headers['Content-Security-Policy'].includes(`script-src 'self' 'wasm-unsafe-eval' ${expected};`));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('missing dir yields no hashes and a strict script-src', () => {
  assert.deepStrictEqual(inlineScriptHashes(path.join(os.tmpdir(), 'does-not-exist-aap-823')), []);
  const headers = {};
  applySecurityHeaders({ setHeader: (k, v) => (headers[k] = v) }, []);
  assert.ok(headers['Content-Security-Policy'].includes("script-src 'self' 'wasm-unsafe-eval'; style-src"));
  assert.ok(!/script-src[^;]*'unsafe-(eval|inline)'/.test(headers['Content-Security-Policy']));
});
