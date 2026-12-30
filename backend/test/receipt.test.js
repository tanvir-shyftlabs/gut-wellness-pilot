// AI-Pilot [AAP-832]: receipt ID format and uniqueness
const test = require('node:test');
const assert = require('node:assert');
const { newReceiptId } = require('../src/lib/receipt');

test('receipt ID matches the contract regex', () => {
  for (let i = 0; i < 100; i++) assert.match(newReceiptId(), /^WR-[0-9A-HJKMNP-TV-Z]{26}$/);
});

test('1000 receipt IDs are unique', () => {
  const ids = new Set(Array.from({ length: 1000 }, newReceiptId));
  assert.strictEqual(ids.size, 1000);
});
