// AI-Pilot [AAP-819]: config defaults and flag/number parsing
const test = require('node:test');
const assert = require('node:assert');
const { loadConfig } = require('../src/lib/config');

const defaults = {
  REAL_USER_TESTING_ENABLED: false,
  IP_RATE_LIMIT_ENABLED: false,
  SYNTHETIC_MODE: false,
  FEEDBACK_DAILY_CAP: 500,
  REPORT_DAILY_CAP: 100,
  REPORT_SESSION_CAP: 5,
  REPORT_IP_PER_MIN: 10,
  EVENTS_DAILY_CAP: 10000,
  CONSENT_RETENTION_MONTHS: 12,
};

test('empty env gives defaults', () => {
  assert.deepStrictEqual(loadConfig({}), defaults);
});

test('only MONGODB_URI and REDIS_URL set does not throw and gives defaults', () => {
  const cfg = loadConfig({ MONGODB_URI: 'mongodb://localhost/db', REDIS_URL: 'redis://localhost' });
  assert.deepStrictEqual(cfg, { ...defaults, MONGODB_URI: 'mongodb://localhost/db', REDIS_URL: 'redis://localhost' });
});

test('flags parse "false" as false and "true" as true; numbers coerce', () => {
  assert.strictEqual(loadConfig({ REAL_USER_TESTING_ENABLED: 'false' }).REAL_USER_TESTING_ENABLED, false);
  assert.strictEqual(loadConfig({ REAL_USER_TESTING_ENABLED: 'true' }).REAL_USER_TESTING_ENABLED, true);
  assert.strictEqual(loadConfig({ IP_RATE_LIMIT_ENABLED: 'true' }).IP_RATE_LIMIT_ENABLED, true);
  assert.strictEqual(loadConfig({ REPORT_DAILY_CAP: '250' }).REPORT_DAILY_CAP, 250);
});

test('invalid numbers are rejected', () => {
  assert.throws(() => loadConfig({ REPORT_DAILY_CAP: '-1' }));
  assert.throws(() => loadConfig({ REPORT_DAILY_CAP: 'abc' }));
});

// AI-Pilot [AAP-825]: EVENTS_DAILY_CAP parses from env
test('EVENTS_DAILY_CAP coerces to a number', () => {
  assert.strictEqual(loadConfig({ EVENTS_DAILY_CAP: '5' }).EVENTS_DAILY_CAP, 5);
});
