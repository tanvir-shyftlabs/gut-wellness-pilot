// AI-Pilot [AAP-842]: unit tests for the withdraw-consent CLI with fake auth and fetch
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { run, type Deps } from '../scripts/withdraw-consent.ts';

const ID = 'WR-' + '0'.repeat(26);
const TOKEN = 'secret-id-token';

function harness(opts: { status?: number; body?: unknown; authThrows?: boolean; fetchThrows?: boolean; env?: Record<string, string> } = {}) {
  const log = { out: [] as string[], err: [] as string[], auth: 0, fetch: [] as { url: string; init: any }[] };
  const deps: Deps = {
    env: opts.env ?? { WITHDRAW_API_URL: 'https://admin.example', IAP_CLIENT_ID: 'client-id' },
    getAuthHeaders: async () => {
      log.auth++;
      if (opts.authThrows) throw new Error(`no creds ${TOKEN}`);
      return { Authorization: `Bearer ${TOKEN}` };
    },
    fetch: async (url, init) => {
      log.fetch.push({ url, init });
      if (opts.fetchThrows) throw new Error('down');
      return { status: opts.status ?? 200, json: async () => opts.body };
    },
    out: (l) => log.out.push(l),
    err: (l) => log.err.push(l),
  };
  return { deps, log };
}
const ok = (alreadyWithdrawn: boolean) => ({ status: 200, body: { receiptId: ID, status: 'withdrawn', withdrawnAt: '2026-01-01T00:00:00.000Z', alreadyWithdrawn } });

describe('withdraw-consent', () => {
  for (const argv of [[], ['nope'], [ID + 'X']]) {
    it(`exit 2 before auth/network for ${JSON.stringify(argv)}`, async () => {
      const { deps, log } = harness();
      assert.equal(await run(argv, deps), 2);
      assert.equal(log.auth, 0);
      assert.equal(log.fetch.length, 0);
    });
  }

  it('withdrawn -> 0', async () => {
    const { deps, log } = harness(ok(false));
    assert.equal(await run([ID], deps), 0);
    assert.deepEqual(log.out, [`withdrawn ${ID} 2026-01-01T00:00:00.000Z`]);
  });

  it('already withdrawn -> 0', async () => {
    const { deps, log } = harness(ok(true));
    assert.equal(await run([ID], deps), 0);
    assert.deepEqual(log.out, [`already withdrawn ${ID} 2026-01-01T00:00:00.000Z`]);
  });

  it('404 -> 1 not found', async () => {
    const { deps, log } = harness({ status: 404 });
    assert.equal(await run([ID], deps), 1);
    assert.match(log.out[0], /not found/);
  });

  it('auth failure -> 2 with gcloud hint, no fetch, no token', async () => {
    const { deps, log } = harness({ authThrows: true });
    assert.equal(await run([ID], deps), 2);
    assert.match(log.err.join('\n'), /gcloud auth login/);
    assert.equal(log.fetch.length, 0);
    assert.ok(!log.err.join().includes(TOKEN));
  });

  // AI-Pilot [AAP-848]: IAP refusal names the group and client ID, never the token
  for (const status of [401, 403]) {
    it(`${status} -> 2 with IAP refusal hint, no token`, async () => {
      const { deps, log } = harness({ status });
      assert.equal(await run([ID], deps), 2);
      assert.match(log.err.join('\n'), /refused by IAP.*IAP_CLIENT_ID/);
      assert.ok(!log.out.concat(log.err).join().includes(TOKEN));
      assert.ok(!log.err.join().includes('client-id'));
    });
  }

  for (const [name, o] of [
    ['401', { status: 401 }],
    ['500', { status: 500 }],
    ['malformed 200', { status: 200, body: {} }],
    ['fetch rejection', { fetchThrows: true }],
    ['unset WITHDRAW_API_URL', { env: { IAP_CLIENT_ID: 'c' } }],
    ['unset IAP_CLIENT_ID', { env: { WITHDRAW_API_URL: 'https://a' } }],
  ] as const) {
    it(`${name} -> 2`, async () => {
      const { deps } = harness(o);
      assert.equal(await run([ID], deps), 2);
    });
  }

  it('sends POST with bearer and body; token not printed', async () => {
    const { deps, log } = harness(ok(false));
    await run([ID], deps);
    const { url, init } = log.fetch[0];
    assert.equal(url, 'https://admin.example/api/admin/consent/withdraw');
    assert.equal(init.method, 'POST');
    assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`);
    assert.deepEqual(JSON.parse(init.body), { receiptId: ID });
    assert.ok(!log.out.concat(log.err).join().includes(TOKEN));
  });

  it('full route URL is not doubled', async () => {
    const { deps, log } = harness({ ...ok(false), env: { WITHDRAW_API_URL: 'https://a/api/admin/consent/withdraw/', IAP_CLIENT_ID: 'c' } });
    await run([ID], deps);
    assert.equal(log.fetch[0].url, 'https://a/api/admin/consent/withdraw');
  });

  it('source never reads a key file', () => {
    const src = readFileSync(new URL('../scripts/withdraw-consent.ts', import.meta.url), 'utf8');
    assert.ok(!/readFile|keyFile/.test(src.replace(/\/\/.*$/gm, '')));
  });
});
