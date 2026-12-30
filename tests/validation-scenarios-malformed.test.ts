// AI-Pilot [AAP-828]: malformed scenario files fail with the file name; mismatches fail with the scenario id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkScenario, parseScenarioFile } from './validation-scenarios-loader';

const dir = mkdtempSync(join(tmpdir(), 'scenarios-'));
const valid = {
  id: 'synthetic-test',
  status: 'draft-unapproved',
  input: { answers: [], age: 30, bmi: 22, diet: 'vegetarian' },
  expected: {
    scores: { meals: 0, hydration: 0, sleep: 0, stress: 0, activity: 0, symptoms: 0 },
    redFlags: [],
    consultRequired: false,
  },
};
const { expected: _omit, ...noExpected } = valid;
const cases: [string, string][] = [
  ['bad-json.json', '{ not json'],
  ['no-expected.json', JSON.stringify(noExpected)],
  ['bad-status.json', JSON.stringify({ ...valid, status: 'maybe' })],
  ['extra-key.json', JSON.stringify({ ...valid, extra: 1 })],
];

for (const [file, body] of cases) {
  test(`malformed ${file} fails naming the file`, () => {
    writeFileSync(join(dir, file), body);
    assert.throws(() => parseScenarioFile(join(dir, file)), (e: Error) => e.message.startsWith(`${file}: `));
  });
}

test('missing expected red flag fails naming the scenario id', () => {
  const file = join(dir, 'missing-flag.json');
  writeFileSync(file, JSON.stringify({ ...valid, expected: { ...valid.expected, redFlags: ['blood-in-stool'], consultRequired: true } }));
  assert.throws(() => checkScenario(parseScenarioFile(file)), /^Error: synthetic-test: expected red flag "blood-in-stool" was not produced/);
});
