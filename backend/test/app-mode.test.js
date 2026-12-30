// AI-Pilot [AAP-822]: table-driven mode x method x path tests for the APP_MODE allowlist
const test = require('node:test');
const assert = require('node:assert');
const { parseAppMode, isAllowed } = require('../src/lib/app-mode');

const assets = new Set(['_next', 'favicon.ico', 'index.html']);
const rows = [
  // [method, path, participant, study, admin]
  ['GET', '/', true, false, false],
  ['GET', '/welcome', true, false, false],
  ['GET', '/report', true, false, false],
  ['GET', '/_next/static/a.js', true, true, false],
  ['GET', '/favicon.ico', true, true, false],
  ['POST', '/api/report', true, false, false],
  ['POST', '/api/consent', true, false, false],
  ['POST', '/api/feedback', true, false, false],
  ['POST', '/api/events', true, false, false],
  ['GET', '/api/config', true, false, false],
  ['GET', '/health', true, true, true],
  ['GET', '/api/health', true, true, true],
  ['HEAD', '/health', true, true, true],
  ['POST', '/health', false, false, false],
  ['GET', '/study', false, true, false],
  ['GET', '/study.txt', false, true, false],
  ['GET', '/study/x', false, true, false],
  ['GET', '/api/study/metrics', false, true, false],
  ['POST', '/api/study/metrics', false, false, false],
  ['POST', '/api/admin/consent/withdraw', false, false, true],
  ['GET', '/api/admin/consent/withdraw', false, false, false],
  ['POST', '/api/admin', false, false, false],
  ['GET', '/api/reportX', false, false, false],
  ['GET', '/studyfoo', false, false, false],
  ['GET', '/api/study/metrics/extra', false, false, false],
  ['GET', '/_nextfoo', false, false, false],
  ['GET', '/../study', false, false, false],
  ['GET', '/_next/../study', false, false, false],
  ['GET', '/favicon.ico/../study', false, false, false],
  ['GET', '/_next/..\\study', false, false, false],
  ['GET', '/_next/a\0b', false, false, false],
];

for (const [method, p, ...expected] of rows) {
  ['participant', 'study', 'admin'].forEach((mode, i) => {
    test(`${mode} ${method} ${p} -> ${expected[i]}`, () => {
      assert.strictEqual(isAllowed(mode, method, p, assets), expected[i]);
    });
  });
}

test('parseAppMode defaults unset and empty to participant', () => {
  assert.strictEqual(parseAppMode({}), 'participant');
  assert.strictEqual(parseAppMode({ APP_MODE: '' }), 'participant');
  assert.strictEqual(parseAppMode({ APP_MODE: 'admin' }), 'admin');
});

test('parseAppMode rejects unknown mode with code and no value in message', () => {
  assert.throws(() => parseAppMode({ APP_MODE: 'bogus' }), (e) => e.code === 'invalid_app_mode' && !e.message.includes('bogus'));
});
