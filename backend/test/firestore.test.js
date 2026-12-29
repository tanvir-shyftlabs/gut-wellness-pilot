// AI-Pilot [AAP-819]: isConfigured and the 503 not_configured helper
const test = require('node:test');
const assert = require('node:assert');
const { isConfigured, notConfigured } = require('../src/lib/firestore');

test('isConfigured follows GCP_PROJECT and FIRESTORE_EMULATOR_HOST', () => {
  const saved = { p: process.env.GCP_PROJECT, e: process.env.FIRESTORE_EMULATOR_HOST };
  try {
    delete process.env.GCP_PROJECT;
    delete process.env.FIRESTORE_EMULATOR_HOST;
    assert.strictEqual(isConfigured(), false);
    process.env.GCP_PROJECT = 'demo';
    assert.strictEqual(isConfigured(), true);
  } finally {
    for (const [k, v] of [['GCP_PROJECT', saved.p], ['FIRESTORE_EMULATOR_HOST', saved.e]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('notConfigured sends 503 not_configured', () => {
  const res = { writeHead(s, h) { this.status = s; this.headers = h; }, end(b) { this.body = b; } };
  notConfigured(res);
  assert.strictEqual(res.status, 503);
  assert.deepStrictEqual(JSON.parse(res.body), { error: 'not_configured' });
});
