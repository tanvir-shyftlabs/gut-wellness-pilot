#!/usr/bin/env node
// AI-Pilot [AAP-840]: smoke test of the service HTTP contract, then .atlas/live-check.mjs
import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_URL = 'https://arch-2026122910245-7a6ef-mdkfn2i2tq-uc.a.run.app';
const TIMEOUT_MS = 15000;

async function request(base, method, path, init = {}) {
  try {
    const res = await fetch(base + path, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...init,
    });
    return { res };
  } catch (err) {
    const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    return { error: timedOut ? `request timed out after ${TIMEOUT_MS / 1000}s` : `request failed: ${err?.cause?.code ?? err?.message}` };
  }
}

function expectStatus(want) {
  return async ({ res }) => (res.status === want ? null : `expected ${want}, got ${res.status}`);
}

const CHECKS = [
  { name: 'GET /health', method: 'GET', path: '/health', verify: expectStatus(200) },
  {
    name: 'GET /',
    method: 'GET',
    path: '/',
    verify: async ({ res }) => {
      if (res.status !== 200) return `expected 200, got ${res.status}`;
      for (const h of ['content-security-policy', 'strict-transport-security']) {
        if (!res.headers.get(h)) return `missing ${h} header`;
      }
      return null;
    },
  },
  { name: 'GET /study', method: 'GET', path: '/study', verify: expectStatus(404) },
  { name: 'GET /api/study/metrics', method: 'GET', path: '/api/study/metrics', verify: expectStatus(404) },
  // No body: in admin mode a body could trigger a real withdrawal.
  { name: 'POST /api/admin/consent/withdraw', method: 'POST', path: '/api/admin/consent/withdraw', verify: expectStatus(404) },
  {
    name: 'GET /api/config',
    method: 'GET',
    path: '/api/config',
    verify: async ({ res }) => {
      if (res.status !== 200) return `expected 200, got ${res.status}`;
      const body = await res.json().catch(() => null);
      return body?.pilotOpen === false ? null : `pilotOpen was ${JSON.stringify(body?.pilotOpen)}`;
    },
  },
  {
    // AI-Pilot [AAP-849]: 503 pilot_closed or not_configured rejects before the body is read; no Gemini call.
    name: 'POST /api/report',
    method: 'POST',
    path: '/api/report',
    init: { headers: { 'content-type': 'application/json' }, body: '{}' },
    verify: async ({ res }) => {
      if (res.status === 400) return null;
      if (res.status === 503) {
        const body = await res.json().catch(() => null);
        if (body?.error === 'pilot_closed' || body?.error === 'not_configured') return null;
      }
      return `expected 400, got ${res.status}`;
    },
  },
];

/** @returns {Promise<{name: string, ok: boolean, detail: string}[]>} */
export async function runChecks(url) {
  const base = url.replace(/\/+$/, '');
  const results = [];
  for (const c of CHECKS) {
    const out = await request(base, c.method, c.path, c.init);
    let detail = out.error ?? null;
    if (!detail) {
      try {
        detail = await c.verify(out);
      } catch (err) {
        detail = `unexpected response: ${err?.message}`;
      }
    }
    results.push({ name: c.name, ok: !detail, detail: detail ?? '' });
  }
  return results;
}

async function main(argv) {
  const url = argv.find((a) => /^https?:\/\//.test(a)) ?? (argv.some((a) => !a.startsWith('--')) ? null : DEFAULT_URL);
  const plainHttp = argv.includes('--plain-http');
  if (!url || argv.some((a) => a.startsWith('--') && a !== '--plain-http')) {
    console.error('usage: npm run smoke -- [url] [--plain-http]');
    return 1;
  }
  const base = url.replace(/\/+$/, '');
  console.log(`smoke: ${base}`);
  const results = await runChecks(base);
  for (const r of results) console.log(r.ok ? `PASS ${r.name}` : `FAIL ${r.name}: ${r.detail}`);
  const failed = results.filter((r) => !r.ok).map((r) => r.name);
  if (failed.length) {
    console.log(`smoke: FAILED: ${failed.join(', ')} (live-check skipped)`);
    return 1;
  }
  const liveCheck = fileURLToPath(new URL('../.atlas/live-check.mjs', import.meta.url));
  const args = [liveCheck, base, ...(plainHttp ? ['--plain-http'] : [])];
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { stdio: 'inherit' });
    child.on('error', (err) => {
      console.log(`smoke: FAILED: live-check (${err.message})`);
      resolve(1);
    });
    child.on('close', (code) => resolve(code ?? 1));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
