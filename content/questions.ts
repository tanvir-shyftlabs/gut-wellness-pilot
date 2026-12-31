import { z } from 'zod';
import { checkUnique, id, option, reviewStatus, text } from './schemas';

// AI-Pilot [AAP-820]: diet preference asked on About you; drives question branches.
export const dietPreferenceSchema = z.object({
  id,
  text,
  options: z.array(option.extend({ note: text })).min(2),
});

export const dietPreference = dietPreferenceSchema.parse({
  id: 'diet-preference',
  text: 'Which best describes what you eat?',
  options: [
    { id: 'vegetarian', label: 'Vegetarian', note: 'No meat, fish or eggs' },
    { id: 'non-vegetarian', label: 'Non-vegetarian', note: 'Includes eggs, chicken, fish or meat' },
  ],
});

export const dietPreferenceOptions = dietPreference.options;

// AI-Pilot [AAP-820]: adaptive MCQ bank; showWhen points at an earlier answer.
export const topic = z.enum(['meals', 'hydration', 'sleep', 'stress', 'activity', 'symptoms']);

export const questionSchema = z.object({
  id,
  topic,
  text,
  why: text,
  options: z.array(option).min(2),
  multi: z.boolean().optional(),
  showWhen: z.object({ questionId: id, optionId: id }).optional(),
  reviewStatus,
});

export const questionsSchema = z.array(questionSchema).superRefine((qs, ctx) => {
  const questionIds = qs.map(q => q.id);
  checkUnique([dietPreference.id, ...questionIds], 'question id', ctx);
  checkUnique(
    [...dietPreference.options, ...qs.flatMap(q => q.options)].map(o => o.id),
    'option id',
    ctx,
  );
  // A branch may only depend on diet preference or a question asked before it.
  qs.forEach((q, i) => {
    if (!q.showWhen) return;
    const { questionId, optionId } = q.showWhen;
    const target = questionId === dietPreference.id ? dietPreference : qs.slice(0, i).find(p => p.id === questionId);
    if (!target) ctx.addIssue({ code: 'custom', path: [i, 'showWhen'], message: `unknown or later question: ${questionId}` });
    else if (!target.options.some(o => o.id === optionId))
      ctx.addIssue({ code: 'custom', path: [i, 'showWhen'], message: `unknown option ${optionId} on ${questionId}` });
  });
});

const showForDiet = (optionId: string) => ({ questionId: 'diet-preference', optionId });

export const questions = questionsSchema.parse([
  {
    id: 'largest-meal',
    topic: 'meals',
    text: 'When is your largest meal of the day?',
    why: 'Late heavy meals are linked with acidity and slower digestion.',
    options: [
      { id: 'largest-meal-lunch', label: 'Lunch, 12 to 2 pm' },
      { id: 'largest-meal-early-evening', label: 'Early evening, 5 to 7 pm' },
      { id: 'largest-meal-late-dinner', label: 'Dinner, after 9 pm' },
      { id: 'largest-meal-varies', label: 'It changes every day' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'water-intake',
    topic: 'hydration',
    text: 'How much water do you drink on a usual day?',
    why: 'Fluids and fibre work together to keep stools regular.',
    options: [
      { id: 'water-under-1l', label: 'Under 1 litre' },
      { id: 'water-1-2l', label: '1 to 2 litres' },
      { id: 'water-2-3l', label: '2 to 3 litres' },
      { id: 'water-over-3l', label: 'Over 3 litres' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'sleep-hours',
    topic: 'sleep',
    text: 'How many hours do you sleep on a weeknight?',
    why: 'Short sleep changes hunger signals and gut rhythm.',
    options: [
      { id: 'sleep-under-5h', label: 'Under 5 hours' },
      { id: 'sleep-5-6h', label: '5 to 6 hours' },
      { id: 'sleep-7-8h', label: '7 to 8 hours' },
      { id: 'sleep-over-8h', label: 'Over 8 hours' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'veg-protein-foods',
    topic: 'meals',
    text: 'Which protein foods do you eat most weeks?',
    why: 'Protein variety affects fibre, fullness and how heavy meals feel.',
    options: [
      { id: 'veg-protein-dal', label: 'Dal and legumes' },
      { id: 'veg-protein-paneer-curd', label: 'Paneer or curd' },
      { id: 'veg-protein-soy-tofu', label: 'Soy or tofu' },
      { id: 'veg-protein-sprouts-nuts', label: 'Sprouts and nuts' },
      { id: 'veg-protein-eggless', label: 'Eggless' },
    ],
    multi: true,
    showWhen: showForDiet('vegetarian'),
    reviewStatus: 'draft',
  },
  {
    id: 'nonveg-cooking-method',
    topic: 'meals',
    text: 'How is your meat or fish usually cooked?',
    why: 'Frying and heavy gravies slow digestion more than grilling or light curries.',
    options: [
      { id: 'cooking-fried', label: 'Fried' },
      { id: 'cooking-oily-gravy', label: 'Rich, oily gravy' },
      { id: 'cooking-light-curry', label: 'Light curry' },
      { id: 'cooking-grilled-baked', label: 'Grilled or baked' },
    ],
    showWhen: showForDiet('non-vegetarian'),
    reviewStatus: 'draft',
  },
  // AI-Pilot [AAP-851]: stress and activity questions so their scores come from answers.
  {
    id: 'stress-days',
    topic: 'stress',
    text: 'On how many days in a usual week do you feel stressed?',
    why: 'Stress can affect digestion and appetite.',
    options: [
      { id: 'stress-rarely', label: 'Rarely or never' },
      { id: 'stress-1-2-days', label: '1 to 2 days' },
      { id: 'stress-3-4-days', label: '3 to 4 days' },
      { id: 'stress-5-plus-days', label: '5 days or more' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'activity-days',
    topic: 'activity',
    text: 'On how many days in a usual week are you active for 30 minutes or more, such as brisk walking?',
    why: 'Regular movement helps keep digestion moving.',
    options: [
      { id: 'activity-5-plus-days', label: '5 days or more' },
      { id: 'activity-3-4-days', label: '3 to 4 days' },
      { id: 'activity-1-2-days', label: '1 to 2 days' },
      { id: 'activity-rarely', label: 'Rarely or never' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'weekly-symptoms',
    topic: 'symptoms',
    text: 'Which of these do you notice at least once a week?',
    why: 'Your answer decides which follow-up questions you see next.',
    options: [
      { id: 'symptom-bloating', label: 'Bloating after meals' },
      { id: 'symptom-acidity', label: 'Acidity or heartburn' },
      { id: 'symptom-constipation', label: 'Constipation' },
      { id: 'symptom-blood-in-stool', label: 'Blood in stool or black stool' },
      { id: 'symptom-none', label: 'None of these symptoms' },
    ],
    multi: true,
    reviewStatus: 'draft',
  },
  {
    id: 'health-conditions',
    topic: 'symptoms',
    text: 'Do you live with any of these health conditions?',
    why: 'Some conditions change what is safe to suggest, so the report adds a note to check with your doctor.',
    options: [
      { id: 'condition-diabetes', label: 'Diabetes' },
      { id: 'condition-thyroid', label: 'Thyroid condition' },
      { id: 'condition-high-bp', label: 'High blood pressure' },
      { id: 'condition-pcos', label: 'Polycystic ovary syndrome (PCOS)' },
      { id: 'condition-ibs', label: 'Irritable bowel syndrome' },
      { id: 'condition-food-allergy', label: 'Food allergy' },
      { id: 'condition-none', label: 'None of these conditions' },
    ],
    multi: true,
    reviewStatus: 'draft',
  },
]);

export type DietPreference = z.infer<typeof dietPreferenceSchema>;
export type Question = z.infer<typeof questionSchema>;
