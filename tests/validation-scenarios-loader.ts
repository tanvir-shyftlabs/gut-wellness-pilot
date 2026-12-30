// AI-Pilot [AAP-828]: loads, validates and checks clinical validation scenarios against score().
import { readFileSync, readdirSync } from 'node:fs';
import { basename } from 'node:path';
import { z } from 'zod';
import { score } from '../backend/lib/scoring';

export const scenarioSchema = z.strictObject({
  id: z.string().min(1),
  status: z.enum(['draft-unapproved', 'approved']),
  input: z.strictObject({
    answers: z.array(z.strictObject({ questionId: z.string(), optionId: z.string() })),
    age: z.number(),
    gender: z.string().optional(),
    bmi: z.number(),
    diet: z.string(),
  }),
  expected: z.strictObject({
    scores: z.record(z.string(), z.number().int()),
    redFlags: z.array(z.string()),
    consultRequired: z.boolean(),
  }),
});

export type Scenario = z.infer<typeof scenarioSchema>;

export function parseScenarioFile(path: string): Scenario {
  const file = basename(path);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    throw new Error(`${file}: invalid JSON: ${(e as Error).message}`);
  }
  const r = scenarioSchema.safeParse(raw);
  if (!r.success) {
    const why = r.error.issues.map(i => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    throw new Error(`${file}: invalid scenario: ${why}`);
  }
  return r.data;
}

export function listScenarioFiles(dir: string): string[] {
  return readdirSync(dir).filter(f => f.endsWith('.json')).sort();
}

// Throws an error starting with the scenario id when score() disagrees with expected.
export function checkScenario(s: Scenario): void {
  const r = score(s.input);
  const fail = (msg: string) => {
    throw new Error(`${s.id}: ${msg}`);
  };
  const got = r.redFlags.map(f => f.id);
  for (const f of s.expected.redFlags) if (!got.includes(f)) fail(`expected red flag "${f}" was not produced`);
  for (const f of got) if (!s.expected.redFlags.includes(f)) fail(`unexpected red flag "${f}" was produced`);
  if (r.consultRequired !== s.expected.consultRequired)
    fail(`consult required: expected ${s.expected.consultRequired}, actual ${r.consultRequired}`);
  const domains = new Set([...Object.keys(r.scores), ...Object.keys(s.expected.scores)]);
  for (const d of domains)
    if (r.scores[d] !== s.expected.scores[d]) fail(`scores.${d}: expected ${s.expected.scores[d]}, actual ${r.scores[d]}`);
}
