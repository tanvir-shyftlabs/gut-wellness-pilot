import { z } from 'zod';
import { checkUnique, id, text } from './schemas';
import { questions, topic } from './questions';

// AI-Pilot [AAP-820]: scoring weights and red-flag rules as data; checked against the question bank.
const answerRef = z.object({ questionId: id, optionId: id });

function checkRefs(refs: { questionId: string; optionId: string }[], path: (string | number)[], ctx: z.RefinementCtx) {
  for (const { questionId, optionId } of refs) {
    const q = questions.find(q => q.id === questionId);
    if (!q) ctx.addIssue({ code: 'custom', path, message: `unknown question: ${questionId}` });
    else if (!q.options.some(o => o.id === optionId))
      ctx.addIssue({ code: 'custom', path, message: `unknown option ${optionId} on ${questionId}` });
  }
}

export const scoringRuleSchema = answerRef.extend({ id, domain: topic, weight: z.number().int().min(-10).max(10) });

export const scoringRulesSchema = z.array(scoringRuleSchema).superRefine((rules, ctx) => {
  checkUnique(rules.map(r => r.id), 'scoring rule id', ctx);
  rules.forEach((r, i) => checkRefs([r], [i], ctx));
});

export const redFlagSchema = z.object({ id, when: z.array(answerRef).min(1), message: text });

export const redFlagsSchema = z.array(redFlagSchema).superRefine((flags, ctx) => {
  checkUnique(flags.map(f => f.id), 'red flag id', ctx);
  flags.forEach((f, i) => checkRefs(f.when, [i, 'when'], ctx));
});

// Draft weights: a positive weight lowers the domain score (more concern). Clinical team to review.
const rule = (questionId: string, optionId: string, domain: z.infer<typeof topic>, weight: number) => ({
  id: optionId,
  questionId,
  optionId,
  domain,
  weight,
});

export const scoringRules = scoringRulesSchema.parse([
  rule('largest-meal', 'largest-meal-lunch', 'meals', 0),
  rule('largest-meal', 'largest-meal-early-evening', 'meals', 1),
  rule('largest-meal', 'largest-meal-late-dinner', 'meals', 3),
  rule('largest-meal', 'largest-meal-varies', 'meals', 2),
  rule('water-intake', 'water-under-1l', 'hydration', 3),
  rule('water-intake', 'water-1-2l', 'hydration', 2),
  rule('water-intake', 'water-2-3l', 'hydration', 0),
  rule('water-intake', 'water-over-3l', 'hydration', 0),
  rule('sleep-hours', 'sleep-under-5h', 'sleep', 3),
  rule('sleep-hours', 'sleep-5-6h', 'sleep', 2),
  rule('sleep-hours', 'sleep-7-8h', 'sleep', 0),
  rule('sleep-hours', 'sleep-over-8h', 'sleep', 1),
  rule('veg-protein-foods', 'veg-protein-dal', 'meals', 0),
  rule('veg-protein-foods', 'veg-protein-paneer-curd', 'meals', 0),
  rule('veg-protein-foods', 'veg-protein-soy-tofu', 'meals', 0),
  rule('veg-protein-foods', 'veg-protein-sprouts-nuts', 'meals', 0),
  rule('veg-protein-foods', 'veg-protein-eggless', 'meals', 0),
  rule('nonveg-cooking-method', 'cooking-fried', 'meals', 3),
  rule('nonveg-cooking-method', 'cooking-oily-gravy', 'meals', 2),
  rule('nonveg-cooking-method', 'cooking-light-curry', 'meals', 0),
  rule('nonveg-cooking-method', 'cooking-grilled-baked', 'meals', 0),
  // AI-Pilot [AAP-851]: draft points for stress and activity, 0 to 3.
  rule('stress-days', 'stress-rarely', 'stress', 0),
  rule('stress-days', 'stress-1-2-days', 'stress', 1),
  rule('stress-days', 'stress-3-4-days', 'stress', 2),
  rule('stress-days', 'stress-5-plus-days', 'stress', 3),
  rule('activity-days', 'activity-5-plus-days', 'activity', 0),
  rule('activity-days', 'activity-3-4-days', 'activity', 1),
  rule('activity-days', 'activity-1-2-days', 'activity', 2),
  rule('activity-days', 'activity-rarely', 'activity', 3),
  rule('weekly-symptoms', 'symptom-bloating', 'symptoms', 2),
  rule('weekly-symptoms', 'symptom-acidity', 'symptoms', 2),
  rule('weekly-symptoms', 'symptom-constipation', 'symptoms', 2),
  rule('weekly-symptoms', 'symptom-blood-in-stool', 'symptoms', 3),
  rule('weekly-symptoms', 'symptom-none', 'symptoms', 0),
]);

export const redFlags = redFlagsSchema.parse([
  {
    id: 'blood-in-stool',
    when: [{ questionId: 'weekly-symptoms', optionId: 'symptom-blood-in-stool' }],
    message:
      'Blood in stool or black stool can be a sign of a problem that needs a doctor. Please see a doctor soon, before you change your diet.',
  },
]);

export type ScoringRule = z.infer<typeof scoringRuleSchema>;
export type RedFlag = z.infer<typeof redFlagSchema>;

// AI-Pilot [AAP-824]: age and BMI bands as data; min inclusive, max exclusive, contiguous. Draft cut-offs for clinical review.
export const bandSchema = z.object({ id, label: text, min: z.number(), max: z.number() }).refine(b => b.min < b.max, 'band min must be below max');

export const bandsSchema = z.array(bandSchema).min(1).superRefine((bands, ctx) => {
  checkUnique(bands.map(b => b.id), 'band id', ctx);
  bands.forEach((b, i) => {
    if (i > 0 && b.min !== bands[i - 1].max)
      ctx.addIssue({ code: 'custom', path: [i], message: `band ${b.id} must start where the previous band ends` });
  });
});

export const ageBands = bandsSchema.parse([
  { id: '18-29', label: '18\u201329', min: 18, max: 30 },
  { id: '30-44', label: '30\u201344', min: 30, max: 45 },
  { id: '45-59', label: '45\u201359', min: 45, max: 60 },
  { id: '60-100', label: '60\u2013100', min: 60, max: 101 },
]);

export const bmiBands = bandsSchema.parse([
  { id: 'underweight', label: 'Underweight', min: 10, max: 18.5 },
  { id: 'normal', label: 'Normal', min: 18.5, max: 25 },
  { id: 'overweight', label: 'Overweight', min: 25, max: 30 },
  { id: 'obese', label: 'Obese', min: 30, max: 61 },
]);

export type Band = z.infer<typeof bandSchema>;
