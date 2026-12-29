// AI-Pilot [AAP-819]: readJson enforces the 8 KB limit
const test = require('node:test');
const assert = require('node:assert');
const { Readable } = require('node:stream');
const { readJson } = require('../src/lib/body');

function fakeReq(body, headers = {}) {
  const req = Readable.from([Buffer.from(body)]);
  req.headers = headers;
  return req;
}

test('parses a small JSON body', async () => {
  assert.deepStrictEqual(await readJson(fakeReq('{"a":1}')), { a: 1 });
});

test('rejects a body over 8 KB with payload_too_large', async () => {
  await assert.rejects(readJson(fakeReq('x'.repeat(8193))), { code: 'payload_too_large' });
  await assert.rejects(readJson(fakeReq('{}', { 'content-length': '9000' })), { code: 'payload_too_large' });
});

test('rejects invalid JSON', async () => {
  await assert.rejects(readJson(fakeReq('{nope')), { code: 'invalid_json' });
});
