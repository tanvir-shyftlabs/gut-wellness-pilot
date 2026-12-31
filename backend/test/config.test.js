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
  // AI-Pilot [AAP-832]: consent daily cap default
  CONSENT_DAILY_CAP: 500,
  // AI-Pilot [AAP-830, AAP-849, AAP-853]: Gemini defaults; no key and no models unless set; tokens fit a 7-day plan
  AI_FAKE: false,
  REPORT_MAX_OUTPUT_TOKENS: 8192,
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

// AI-Pilot [AAP-830, AAP-849]: Gemini variables parse from env
test('Gemini variables parse from env', () => {
  const cfg = loadConfig({ AI_FAKE: 'true', GEMINI_API_KEY: 'k', GEMINI_MODELS: 'a,b', REPORT_MAX_OUTPUT_TOKENS: '512', K_SERVICE: 'svc' });
  assert.strictEqual(cfg.AI_FAKE, true);
  assert.strictEqual(cfg.GEMINI_API_KEY, 'k');
  assert.strictEqual(cfg.GEMINI_MODELS, 'a,b');
  assert.strictEqual(loadConfig({ GEMINI_API_KEY: '', GEMINI_MODELS: '' }).GEMINI_API_KEY, undefined);
  assert.strictEqual(cfg.REPORT_MAX_OUTPUT_TOKENS, 512);
  assert.strictEqual(cfg.K_SERVICE, 'svc');
  assert.throws(() => loadConfig({ REPORT_MAX_OUTPUT_TOKENS: '0' }));
});
