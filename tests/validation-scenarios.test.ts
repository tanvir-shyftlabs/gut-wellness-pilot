// AI-Pilot [AAP-828]: runs every tests/validation-scenarios/*.json against score(); one test per file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { checkScenario, listScenarioFiles, parseScenarioFile } from './validation-scenarios-loader';

const dir = join(__dirname, 'validation-scenarios');
const files = listScenarioFiles(dir);

test('at least one validation scenario exists', () => assert.ok(files.length > 0, 'no *.json files in tests/validation-scenarios'));

// Name each test by scenario id; a malformed file falls back to its name and fails inside its own test.
const label = (file: string) => {
  try {
    return parseScenarioFile(join(dir, file)).id;
  } catch {
    return file;
  }
};

for (const file of files) {
  test(`scenario ${label(file)} (${file})`, () => checkScenario(parseScenarioFile(join(dir, file))));
}

test('scenario ids are unique', () => {
  const seen = new Map<string, string>();
  for (const file of files) {
    const { id } = parseScenarioFile(join(dir, file));
    assert.ok(!seen.has(id), `duplicate scenario id ${id} in ${seen.get(id)} and ${file}`);
    seen.set(id, file);
  }
});
