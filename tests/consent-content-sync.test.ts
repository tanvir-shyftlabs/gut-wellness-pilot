// AI-Pilot [AAP-832]: backend notice-version mirror stays in sync with content
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { consentNotice } from '../content/consent-notice';

const require = createRequire(import.meta.url);
const backend = require('../backend/src/lib/consent-content.js');

test('backend NOTICE_VERSION matches content consentNotice.version', () => {
  assert.equal(backend.NOTICE_VERSION, consentNotice.version);
});
