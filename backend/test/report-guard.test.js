// AI-Pilot [AAP-830, AAP-853]: output schema and diet guard unit tests for the 7-day plan
const test = require('node:test');
const assert = require('node:assert');
const { outputSchema, checkDiet, MEAL_NAMES } = require('../src/lib/report-guard');

const week = (fill = () => ({ items: ['Moong dal'], nonVeg: false })) =>
  Array.from({ length: 7 }, (_, i) => ({ day: i + 1, meals: MEAL_NAMES.map((name, j) => ({ name, ...fill(i, j) })) }));

// items go into Lunch on `day` (1-based); every other meal is plain dal
const plan = (items, nonVeg = false, day = 1) => ({
  concerns: ['Late dinners may be worth discussing with a dietitian.'],
  dietPlan: {
    label: 'Vegetarian 7-day plan',
    days: week((i, j) => (i === day - 1 && j === 1 ? { items, nonVeg } : { items: ['Moong dal'], nonVeg: false })),
  },
  lifestyle: ['Walk for ten minutes after meals.'],
});
const withDays = (days) => ({ ...plan(['Dal']), dietPlan: { label: 'Plan', days } });
const ok = (o) => outputSchema.safeParse(o).success;

test('vegetarian rejects meat, fish and egg keywords', () => {
  for (const item of ['Chicken curry', 'Masala omelette', 'Prawn fry', 'Keema pav', 'Boiled eggs', 'Fish tikka', 'Prawns masala']) {
    assert.throws(() => checkDiet(plan([item]), 'vegetarian'), { code: 'diet_mismatch' }, item);
  }
});

test('vegetarian rejects a non-vegetarian item on a later day', () => {
  assert.throws(() => checkDiet(plan(['Chicken curry'], false, 6), 'vegetarian'), { code: 'diet_mismatch' });
  assert.throws(() => checkDiet(plan(['Boiled eggs'], false, 7), 'vegetarian'), { code: 'diet_mismatch' });
});

test('vegetarian also rejects keywords in concerns and lifestyle', () => {
  assert.throws(() => checkDiet({ ...plan(['Dal']), lifestyle: ['Add an egg to breakfast.'] }, 'vegetarian'), { code: 'diet_mismatch' });
  assert.throws(() => checkDiet({ ...plan(['Dal']), concerns: ['You eat little fish.'] }, 'vegetarian'), { code: 'diet_mismatch' });
});

test('vegetarian-safe plan passes with nonVeg false even if the model said true', () => {
  const out = checkDiet(plan(['Moong dal', 'Eggless banana cake', 'Hampers of fruit'], true), 'vegetarian');
  assert.strictEqual(out.dietPlan.days[0].meals[1].nonVeg, false);
});

test('non-vegetarian meals are marked from keywords on every day regardless of the model flag', () => {
  const out = checkDiet(plan(['Grilled chicken'], false, 5), 'non-vegetarian');
  assert.strictEqual(out.dietPlan.days[4].meals[1].nonVeg, true);
  assert.strictEqual(out.dietPlan.days.flatMap((d) => d.meals).filter((m) => m.nonVeg).length, 1);
  assert.strictEqual(checkDiet(plan(['Moong dal'], true, 3), 'non-vegetarian').dietPlan.days[2].meals[1].nonVeg, false);
  assert.deepStrictEqual(Object.keys(out.dietPlan), ['label', 'days']);
});

test('schema accepts a valid week, including one at the maximum length', () => {
  assert.ok(ok(plan(['Dal'])));
  assert.ok(ok(withDays(week(() => ({ items: Array(5).fill('x'.repeat(80)), nonVeg: false })))));
});

test('schema rejects a wrong number of days', () => {
  assert.ok(!ok(withDays(week().slice(0, 6))));
  assert.ok(!ok(withDays([...week(), { ...week()[0], day: 8 }])));
});

test('schema rejects duplicate, missing and out-of-order day numbers', () => {
  const dup = week();
  dup[3].day = 3;
  assert.ok(!ok(withDays(dup)));
  const swapped = week();
  [swapped[1], swapped[2]] = [swapped[2], swapped[1]];
  assert.ok(!ok(withDays(swapped)));
  const zeroBased = week().map((d) => ({ ...d, day: d.day - 1 }));
  assert.ok(!ok(withDays(zeroBased)));
});

test('schema rejects a missing, extra, renamed or out-of-order meal', () => {
  const edit = (fn) => {
    const days = week();
    fn(days[4].meals);
    return withDays(days);
  };
  assert.ok(!ok(edit((m) => m.pop())));
  assert.ok(!ok(edit((m) => m.push({ name: 'Supper', items: ['Dal'], nonVeg: false }))));
  assert.ok(!ok(edit((m) => (m[2].name = 'Snack'))));
  assert.ok(!ok(edit((m) => ([m[0], m[1]] = [m[1], m[0]]))));
});

// AI-Pilot [AAP-853]: meal names match ignoring case and surrounding spaces, standard name returned
test('meal names match ignoring case and spaces, and come back in standard form', () => {
  const days = week();
  days[2].meals[2].name = 'Evening Snack';
  days[4].meals[0].name = '  breakfast ';
  const res = outputSchema.safeParse(withDays(days));
  assert.ok(res.success);
  assert.strictEqual(res.data.dietPlan.days[2].meals[2].name, 'Evening snack');
  assert.strictEqual(res.data.dietPlan.days[4].meals[0].name, 'Breakfast');
  assert.strictEqual(checkDiet(res.data, 'vegetarian').dietPlan.days[2].meals[2].name, 'Evening snack');
});

test('schema rejects a meal with 0 or 6 items', () => {
  assert.ok(!ok(plan([])));
  assert.ok(!ok(plan(Array(6).fill('Dal'))));
});

test('schema rejects unknown keys, over-long strings and markup', () => {
  assert.ok(!ok({ ...plan(['Dal']), diagnosis: 'x' }));
  assert.ok(!ok({ ...plan(['Dal']), dietPlan: { ...plan(['Dal']).dietPlan, label: 'x'.repeat(41) } }));
  assert.ok(!ok({ ...plan(['Dal']), dietPlan: { ...plan(['Dal']).dietPlan, meals: [] } }));
  assert.ok(!ok(plan(['x'.repeat(81)])));
  assert.ok(!ok(plan(['<b>Dal</b>'])));
  assert.ok(!ok(plan(['⚠ Dal'])));
});

test('AI_FAKE sample passes the schema and both diets, with varied lunches and dinners', () => {
  const { FAKE_OUTPUT } = require('../src/lib/gemini');
  const parsed = outputSchema.parse(FAKE_OUTPUT);
  assert.doesNotThrow(() => checkDiet(parsed, 'vegetarian'));
  assert.doesNotThrow(() => checkDiet(parsed, 'non-vegetarian'));
  for (const j of [1, 3]) {
    const meals = parsed.dietPlan.days.map((d) => d.meals[j].items.join('|'));
    assert.strictEqual(new Set(meals).size, 7);
  }
});
