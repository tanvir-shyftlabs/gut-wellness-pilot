// AI-Pilot [AAP-819]: IST day boundary either side of midnight
const test = require('node:test');
const assert = require('node:assert');
const { dayKey } = require('../src/lib/day');

test('dayKey uses Asia/Kolkata', () => {
  assert.strictEqual(dayKey(new Date('2026-12-29T18:31:00Z')), '2026-12-30');
  assert.strictEqual(dayKey(new Date('2026-12-29T18:29:00Z')), '2026-12-29');
});
