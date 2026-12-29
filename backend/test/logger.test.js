// AI-Pilot [AAP-819]: logger drops every non-allowlisted field
const test = require('node:test');
const assert = require('node:assert');
const { log } = require('../src/lib/logger');

function capture(fn) {
  const lines = [];
  const orig = process.stdout.write;
  process.stdout.write = (chunk) => {
    lines.push(String(chunk));
    return true;
  };
  try {
    fn();
  } finally {
    process.stdout.write = orig;
  }
  return lines;
}

test('drops body, ip, userAgent and message; keeps allowlisted keys', () => {
  const lines = capture(() =>
    log({
      severity: 'INFO', route: '/health', method: 'GET', status: 200, durationMs: 3, errorCode: 'E', operator: 'op',
      receiptId: 'r1', outcome: 'ok', body: { symptom: 'x' }, ip: '1.2.3.4', userAgent: 'curl', message: 'secret',
    }),
  );
  assert.strictEqual(lines.length, 1);
  assert.ok(lines[0].endsWith('\n'));
  const out = JSON.parse(lines[0]);
  assert.deepStrictEqual(out, {
    severity: 'INFO', route: '/health', method: 'GET', status: 200, durationMs: 3, errorCode: 'E', operator: 'op',
    receiptId: 'r1', outcome: 'ok',
  });
  for (const k of ['body', 'ip', 'userAgent', 'message']) assert.ok(!lines[0].includes(`"${k}"`));
});
