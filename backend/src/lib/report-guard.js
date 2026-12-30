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

// AI-Pilot [AAP-830]: strict model-output shape with UI length caps
const outputSchema = z.strictObject({
  concerns: z.array(plain(200)).min(1).max(5),
  dietPlan: z.strictObject({
    label: plain(40),
    meals: z
      .array(z.strictObject({ name: plain(60), items: z.array(plain(80)).min(1).max(8), nonVeg: z.boolean() }))
      .min(1)
      .max(6),
  }),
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

// AI-Pilot [AAP-830]: enforce chosen diet; nonVeg is recomputed, never taken from the model
function checkDiet(output, diet) {
  const meals = output.dietPlan.meals.map((m) => ({ ...m, nonVeg: hasNonVeg([m.name, ...m.items]) }));
  if (diet === 'vegetarian' && (meals.some((m) => m.nonVeg) || hasNonVeg([...output.concerns, ...output.lifestyle, output.dietPlan.label]))) {
    throw dietError();
  }
  return { ...output, dietPlan: { ...output.dietPlan, meals } };
}

module.exports = { outputSchema, checkDiet };
