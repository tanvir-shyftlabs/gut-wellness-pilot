// AI-Pilot [AAP-840]: smoke checks against a stub server
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
// @ts-expect-error plain .mjs script without type declarations
import { runChecks } from '../scripts/smoke.mjs';

type Check = { name: string; ok: boolean; detail: string };

function stub(overrides: Record<string, [number, object?, Record<string, string>?]> = {}) {
  const secure = { 'content-security-policy': "default-src 'self'", 'strict-transport-security': 'max-age=1' };
  const routes: Record<string, [number, object?, Record<string, string>?]> = {
    'GET /health': [200],
    'GET /': [200, undefined, secure],
    'GET /study': [404],
    'GET /api/study/metrics': [404],
    'POST /api/admin/consent/withdraw': [404],
    'GET /api/config': [200, { pilotOpen: false }],
    'POST /api/report': [400, { error: 'invalid' }],
    ...overrides,
  };
  return createServer((req, res) => {
    const [status, body, headers] = routes[`${req.method} ${req.url}`] ?? [404];
    res.writeHead(status, { 'content-type': 'application/json', ...headers });
    res.end(body ? JSON.stringify(body) : '');
  });
}

async function run(overrides = {}): Promise<Check[]> {
  const server: Server = stub(overrides);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  try {
    return await runChecks(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  } finally {
    server.close();
  }
}

const failed = (rs: Check[]) => rs.filter((r) => !r.ok).map((r) => r.name);

describe('smoke runChecks', () => {
  it('passes when the contract holds', async () => {
    assert.deepEqual(failed(await run()), []);
  });
  it('fails only GET /study when it returns 200', async () => {
    assert.deepEqual(failed(await run({ 'GET /study': [200] })), ['GET /study']);
  });
  it('fails GET / without HSTS', async () => {
    const csp = { 'content-security-policy': "default-src 'self'" };
    assert.deepEqual(failed(await run({ 'GET /': [200, undefined, csp] })), ['GET /']);
  });
  it('accepts 503 pilot_closed on POST /api/report', async () => {
    assert.deepEqual(failed(await run({ 'POST /api/report': [503, { error: 'pilot_closed' }] })), []);
  });
});
