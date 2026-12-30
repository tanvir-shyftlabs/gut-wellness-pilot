// AI-Pilot [AAP-831]: backend launch-gates mirror stays in sync with content
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { launchGates } from '../content/launch-gates';

const require = createRequire(import.meta.url);
const backend = require('../backend/src/lib/launch-gates.js');

test('backend launch-gates mirror matches content', () => {
  assert.deepEqual(
    backend.launchGates,
    launchGates.map(g => ({ id: g.id, name: g.name, status: g.status, approver: g.approver ?? null, approvedOn: g.approvedOn ?? null })),
  );
});
