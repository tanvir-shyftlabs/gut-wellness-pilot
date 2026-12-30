// AI-Pilot [AAP-824]: table-driven tests for score().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score } from '../backend/lib/scoring';
import { redFlags } from '../content/index';

const base = { age: 30, gender: 'f', bmi: 22, diet: 'vegetarian' };
const bad = (e: unknown) => (e as { code?: string }).code === 'invalid_answer';

for (const f of redFlags) {
  test(`red flag ${f.id} fires`, () => {
    const r = score({ ...base, answers: f.when });
    assert.ok(r.redFlags.some(x => x.id === f.id && x.text === f.message));
    assert.equal(r.consultRequired, true);
  });
}

test('no red flag without matching answers', () => {
  const r = score({ ...base, answers: [{ questionId: 'water-intake', optionId: 'water-2-3l' }] });
  assert.deepEqual(r.redFlags, []);
  assert.equal(r.consultRequired, false);
});

const ages: [number, string][] = [[18, '18-29'], [29, '18-29'], [30, '30-44'], [44, '30-44'], [45, '45-59'], [59, '45-59'], [60, '60-100'], [100, '60-100']];
for (const [age, id] of ages) test(`age ${age} -> ${id}`, () => assert.equal(score({ ...base, age, answers: [] }).ageBand, id));

const bmis: [number, string][] = [[10, 'underweight'], [18.4, 'underweight'], [18.5, 'normal'], [24.9, 'normal'], [25, 'overweight'], [29.9, 'overweight'], [30, 'obese'], [60, 'obese']];
for (const [bmi, id] of bmis) test(`bmi ${bmi} -> ${id}`, () => assert.equal(score({ ...base, bmi, answers: [] }).bmiBand, id));

test('per-domain sums', () => {
  const r = score({
    ...base,
    answers: [
      { questionId: 'weekly-symptoms', optionId: 'symptom-bloating' },
      { questionId: 'weekly-symptoms', optionId: 'symptom-acidity' },
      { questionId: 'sleep-hours', optionId: 'sleep-under-5h' },
    ],
  });
  assert.equal(r.scores.symptoms, 4);
  assert.equal(r.scores.sleep, 3);
  assert.equal(r.scores.stress, 0);
});

const ok = { questionId: 'sleep-hours', optionId: 'sleep-under-5h' };
const invalid: [string, Parameters<typeof score>[0]][] = [
  ['unknown question', { ...base, answers: [{ questionId: 'nope', optionId: 'x' }] }],
  ['unknown option', { ...base, answers: [{ questionId: 'sleep-hours', optionId: 'x' }] }],
  ['unknown diet', { ...base, diet: 'vegan', answers: [ok] }],
  ['age low', { ...base, age: 17, answers: [] }],
  ['age high', { ...base, age: 101, answers: [] }],
  ['age NaN', { ...base, age: NaN, answers: [] }],
  ['bmi low', { ...base, bmi: 9.9, answers: [] }],
  ['bmi high', { ...base, bmi: 61, answers: [] }],
];
for (const [name, input] of invalid) test(`invalid_answer: ${name}`, () => assert.throws(() => score(input), bad));

test('deterministic and order independent', () => {
  const answers = [
    { questionId: 'weekly-symptoms', optionId: 'symptom-blood-in-stool' },
    { questionId: 'weekly-symptoms', optionId: 'symptom-bloating' },
    { questionId: 'sleep-hours', optionId: 'sleep-5-6h' },
  ];
  const a = score({ ...base, answers });
  assert.deepEqual(score({ ...base, answers }), a);
  assert.deepEqual(score({ ...base, answers: [...answers].reverse() }), a);
});
