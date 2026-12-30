// AI-Pilot [AAP-849]: Gemini key never reaches the frontend; the old provider is gone outside ADR history
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const SKIP_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'public', '.turbo']);
const TEXT = /\.(c|m)?(j|t)sx?$|\.(json|md|ya?ml|sh|tf|css|html|txt|example)$|^Dockerfile$/;

function files(dir: string, skip = SKIP_DIRS): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return skip.has(e.name) ? [] : files(p, skip);
    return TEXT.test(e.name) || e.name === '.env.example' ? [p] : [];
  });
}

test('frontend sources never read GEMINI_API_KEY or expose it as NEXT_PUBLIC_', () => {
  for (const f of files(path.join(root, 'frontend'))) {
    const src = fs.readFileSync(f, 'utf8');
    assert.ok(!src.includes('GEMINI_API_KEY'), f);
    assert.ok(!/NEXT_PUBLIC_\w*GEMINI/i.test(src), f);
  }
});

test('frontend build output, when present, has no key name or key value', () => {
  const key = process.env.GEMINI_API_KEY;
  const outputs = ['frontend/dist', 'frontend/.next', 'backend/public'].map((d) => path.join(root, d));
  for (const f of outputs.flatMap((d) => files(d, new Set(['node_modules', 'cache'])))) {
    const src = fs.readFileSync(f, 'utf8');
    assert.ok(!src.includes('GEMINI_API_KEY'), f);
    if (key) assert.ok(!src.includes(key), f);
  }
});

test('no "vertex" in code, tests, env files or CI outside docs/adr', () => {
  const self = path.join(root, 'tests', 'ai-provider-scan.test.ts');
  const hits = files(root)
    .filter((f) => f !== self && !f.startsWith(path.join(root, 'docs', 'adr') + path.sep))
    .filter((f) => /vertex/i.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(hits.map((f) => path.relative(root, f)), []);
});
