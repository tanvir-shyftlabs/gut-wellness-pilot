const { z } = require('zod');
const { dietKeywords } = require('../../dist/core.cjs');

// AI-Pilot [AAP-830]: plain one-line text; no markup, markdown or pictographs
const plain = (max) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^<>*#`\p{Extended_Pictographic}\r\n]*$/u);

// AI-Pilot [AAP-853]: fixed meal order for every day of the week
const MEAL_NAMES = ['Breakfast', 'Lunch', 'Evening snack', 'Dinner'];

// AI-Pilot [AAP-853]: one meal with 1 to 5 items
const mealSchema = z.strictObject({ name: plain(60), items: z.array(plain(80)).min(1).max(5), nonVeg: z.boolean() });

// AI-Pilot [AAP-830, AAP-853]: strict model-output shape with UI length caps; 7 days numbered 1-7, 4 meals in fixed order (name case-insensitive, trimmed)
const outputSchema = z.strictObject({
  concerns: z.array(plain(200)).min(1).max(5),
  dietPlan: z
    .strictObject({
      label: plain(40),
      days: z.array(z.strictObject({ day: z.number().int(), meals: z.array(mealSchema).length(MEAL_NAMES.length) })).length(7),
    })
    .superRefine((plan, ctx) => {
      plan.days.forEach((d, i) => {
        if (d.day !== i + 1) ctx.addIssue({ code: 'custom', path: ['days', i, 'day'], message: `expected day ${i + 1}` });
        d.meals.forEach((m, j) => {
          if (m.name.toLowerCase() !== MEAL_NAMES[j].toLowerCase()) ctx.addIssue({ code: 'custom', path: ['days', i, 'meals', j, 'name'], message: `expected ${MEAL_NAMES[j]}` });
        });
      });
    })
    // AI-Pilot [AAP-853]: names already matched ignoring case and spaces; return the standard name
    .transform((plan) => ({ ...plan, days: plan.days.map((d) => ({ ...d, meals: d.meals.map((m, j) => ({ ...m, name: MEAL_NAMES[j] ?? m.name })) })) })),
  lifestyle: z.array(plain(200)).min(1).max(6),
});

// AI-Pilot [AAP-830]: whole-word keyword match, plural forms included ("prawns", not "eggless")
const nonVegPattern = new RegExp(
  `\\b(?:${[...dietKeywords.meat, ...dietKeywords.fish, ...dietKeywords.egg]
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})(?:s|es)?\\b`,
  'i',
);
const hasNonVeg = (texts) => texts.some((t) => nonVegPattern.test(t));

function dietError() {
  return Object.assign(new Error('diet_mismatch'), { code: 'diet_mismatch' });
}

// AI-Pilot [AAP-830, AAP-853]: enforce chosen diet on every meal of every day; nonVeg is recomputed, never taken from the model
function checkDiet(output, diet) {
  const days = output.dietPlan.days.map((d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, nonVeg: hasNonVeg([m.name, ...m.items]) })) }));
  const anyNonVeg = days.some((d) => d.meals.some((m) => m.nonVeg));
  if (diet === 'vegetarian' && (anyNonVeg || hasNonVeg([...output.concerns, ...output.lifestyle, output.dietPlan.label]))) {
    throw dietError();
  }
  return { ...output, dietPlan: { label: output.dietPlan.label, days } };
}

module.exports = { outputSchema, checkDiet, MEAL_NAMES };
