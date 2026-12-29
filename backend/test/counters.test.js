// AI-Pilot [AAP-819]: counters against the Firestore emulator; skipped without it
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');

const skip = !process.env.FIRESTORE_EMULATOR_HOST && 'FIRESTORE_EMULATOR_HOST not set';

test('cap 2 with three concurrent incrementCapped calls allows exactly two', { skip }, async () => {
  process.env.GCP_PROJECT = process.env.GCP_PROJECT || 'demo-gut-wellness';
  const { incrementCapped } = require('../src/lib/counters');
  const docId = `test-${crypto.randomUUID()}`;
  const expireAt = new Date(Date.now() + 60_000);
  const results = await Promise.all([1, 2, 3].map(() => incrementCapped(docId, 2, expireAt)));
  assert.strictEqual(results.filter((r) => r.allowed).length, 2);
  assert.deepStrictEqual(results.map((r) => r.count).sort(), [1, 2, 2]);
});

test('incrementDaily increments a known field and rejects an unknown one', { skip }, async () => {
  process.env.GCP_PROJECT = process.env.GCP_PROJECT || 'demo-gut-wellness';
  const { incrementDaily } = require('../src/lib/counters');
  const { getFirestore } = require('../src/lib/firestore');
  const { dayKey } = require('../src/lib/day');
  const ref = getFirestore().collection('daily_metrics').doc(dayKey());
  const before = (await ref.get()).get('started') || 0;
  await incrementDaily('started', 2);
  assert.strictEqual((await ref.get()).get('started'), before + 2);
  await assert.rejects(incrementDaily('not_a_field'), { code: 'invalid_field' });
});

test.after(async () => {
  if (skip) return;
  await require('../src/lib/firestore').getFirestore().terminate();
});
