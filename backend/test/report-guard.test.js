// AI-Pilot [AAP-830]: output schema and diet guard unit tests
const test = require('node:test');
const assert = require('node:assert');
const { outputSchema, checkDiet } = require('../src/lib/report-guard');

const plan = (items, nonVeg = false) => ({
  concerns: ['Late dinners may be worth discussing with a dietitian.'],
  dietPlan: { label: 'Vegetarian 7-day starter plan', meals: [{ name: 'Lunch', items, nonVeg }] },
  lifestyle: ['Walk for ten minutes after meals.'],
});

test('vegetarian rejects meat, fish and egg keywords', () => {
  for (const item of ['Chicken curry', 'Masala omelette', 'Prawn fry', 'Keema pav', 'Boiled eggs', 'Fish tikka', 'Prawns masala']) {
    assert.throws(() => checkDiet(plan([item]), 'vegetarian'), { code: 'diet_mismatch' }, item);
  }
});

test('vegetarian also rejects keywords in concerns and lifestyle', () => {
  assert.throws(() => checkDiet({ ...plan(['Dal']), lifestyle: ['Add an egg to breakfast.'] }, 'vegetarian'), { code: 'diet_mismatch' });
  assert.throws(() => checkDiet({ ...plan(['Dal']), concerns: ['You eat little fish.'] }, 'vegetarian'), { code: 'diet_mismatch' });
});

test('vegetarian-safe plan passes with nonVeg false even if the model said true', () => {
  const out = checkDiet(plan(['Moong dal', 'Eggless banana cake', 'Hampers of fruit'], true), 'vegetarian');
  assert.strictEqual(out.dietPlan.meals[0].nonVeg, false);
});

test('non-vegetarian meals are marked from keywords regardless of the model flag', () => {
  assert.strictEqual(checkDiet(plan(['Grilled chicken'], false), 'non-vegetarian').dietPlan.meals[0].nonVeg, true);
  assert.strictEqual(checkDiet(plan(['Moong dal'], true), 'non-vegetarian').dietPlan.meals[0].nonVeg, false);
});

test('schema rejects unknown keys, over-long strings and markup', () => {
  assert.ok(outputSchema.safeParse(plan(['Dal'])).success);
  assert.ok(!outputSchema.safeParse({ ...plan(['Dal']), diagnosis: 'x' }).success);
  assert.ok(!outputSchema.safeParse({ ...plan(['Dal']), dietPlan: { label: 'x'.repeat(41), meals: plan(['Dal']).dietPlan.meals } }).success);
  assert.ok(!outputSchema.safeParse(plan(['x'.repeat(81)])).success);
  assert.ok(!outputSchema.safeParse(plan(['<b>Dal</b>'])).success);
  assert.ok(!outputSchema.safeParse(plan(['⚠ Dal'])).success);
});
