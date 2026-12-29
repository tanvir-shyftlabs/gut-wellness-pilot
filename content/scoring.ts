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
