import { Clock, Droplets, Moon, Brain, Footprints, Stethoscope, type LucideIcon } from 'lucide-react';

export const participant = { name: 'Aarav Mehta', age: 34, gender: 'Male', heightCm: 172, weightKg: 74 };

// AI-Pilot [AAP-829]: bmi moved to lib/bmi; relative path so root tsx tests resolve it
export { bmi } from './lib/bmi';

// Asian-Indian cut-offs (WHO Asia-Pacific): orientation only, not a diagnosis.
export const bmiBands = [
  { label: 'Under 18.5', name: 'Lean', from: 12, to: 18.5, tone: 'bg-chart-2' },
  { label: '18.5 to 22.9', name: 'Healthy range', from: 18.5, to: 23, tone: 'bg-success' },
  { label: '23 to 24.9', name: 'Watch zone', from: 23, to: 25, tone: 'bg-warning' },
  { label: '25 and above', name: 'Higher', from: 25, to: 35, tone: 'bg-chart-4' },
];

export function bmiBand(v: number) {
  return bmiBands.find(b => v < b.to) ?? bmiBands[bmiBands.length - 1];
}

export interface Topic {
  id: string;
  label: string;
  icon: LucideIcon;
  tone: string; // chart colour pair
}

export const topics: Topic[] = [
  { id: 'meals', label: 'Meal timings', icon: Clock, tone: 'bg-chart-1/15 text-chart-1' },
  { id: 'hydration', label: 'Hydration', icon: Droplets, tone: 'bg-chart-2/15 text-chart-2' },
  { id: 'sleep', label: 'Sleep', icon: Moon, tone: 'bg-chart-3/15 text-chart-3' },
  { id: 'stress', label: 'Stress', icon: Brain, tone: 'bg-chart-4/15 text-chart-4' },
  { id: 'activity', label: 'Activity', icon: Footprints, tone: 'bg-chart-5/15 text-chart-5' },
  { id: 'symptoms', label: 'Digestive symptoms', icon: Stethoscope, tone: 'bg-chart-6/15 text-chart-6' },
];

export const topic = (id: string) => topics.find(t => t.id === id)!;

export interface Question {
  topic: string;
  text: string;
  why: string;
  options: string[];
  redFlag?: string; // option that triggers a see-a-doctor notice
  multi?: boolean; // several answers can apply
}

export type Diet = 'Vegetarian' | 'Non-vegetarian';
// Held for this session only, like everything else the participant enters.
let chosenDiet: Diet | null = null;
export const getDiet = () => chosenDiet;
export const setDiet = (d: Diet) => { chosenDiet = d; };
// AI-Pilot [AAP-844]: cleared by session reset on Finish
export const resetDiet = () => { chosenDiet = null; };
/** Screens opened directly (before About you) fall back to vegetarian. */
export const activeDiet = (): Diet => chosenDiet ?? 'Vegetarian';

const baseQuestions: Question[] = [
  {
    topic: 'meals',
    text: 'When is your largest meal of the day?',
    why: 'Late heavy meals are linked with acidity and slower digestion.',
    options: ['Lunch, 12 to 2 pm', 'Early evening, 5 to 7 pm', 'Dinner, after 9 pm', 'It changes every day'],
  },
  {
    topic: 'hydration',
    text: 'How much water do you drink on a usual day?',
    why: 'Fluids and fibre work together to keep stools regular.',
    options: ['Under 1 litre', '1 to 2 litres', '2 to 3 litres', 'Over 3 litres'],
  },
  {
    topic: 'sleep',
    text: 'How many hours do you sleep on a weeknight?',
    why: 'Short sleep changes hunger signals and gut rhythm.',
    options: ['Under 5 hours', '5 to 6 hours', '7 to 8 hours', 'Over 8 hours'],
  },
  {
    topic: 'symptoms',
    text: 'Which of these do you notice at least once a week?',
    why: 'Your answer decides which follow-up questions you see next.',
    options: ['Bloating after meals', 'Acidity or heartburn', 'Constipation', 'Blood in stool or black stool'],
    redFlag: 'Blood in stool or black stool',
    multi: true,
  },
  {
    topic: 'symptoms',
    text: 'Do you live with any of these health conditions?',
    why: 'Some conditions change what is safe to suggest, so the report adds a note to check with your doctor.',
    options: ['Diabetes', 'Thyroid condition', 'High blood pressure', 'PCOS', 'Irritable bowel syndrome', 'Food allergy'],
    multi: true,
  },
];

const dietQuestions: Record<Diet, Question[]> = {
  Vegetarian: [
    {
      topic: 'meals',
      text: 'Which of these describe how you eat?',
      why: 'Your answers decide which vegetarian foods and swaps appear in your plan.',
      options: ['Eggless', 'Jain, no root vegetables', 'Dairy every day', 'Mostly home-cooked', 'Lactose-free'],
      multi: true,
    },
    {
      topic: 'meals',
      text: 'Which protein foods do you eat most weeks?',
      why: 'Protein variety affects fibre, fullness and how heavy meals feel.',
      options: ['Dal and legumes', 'Paneer or curd', 'Soy or tofu', 'Sprouts and nuts'],
      multi: true,
    },
  ],
  'Non-vegetarian': [
    {
      topic: 'meals',
      text: 'Which of these describe how you eat?',
      why: 'Your answers decide which foods and swaps appear in your plan.',
      options: ['Eggs most days', 'Chicken or mutton each week', 'Fish or seafood each week', 'Mostly home-cooked', 'Lactose-free'],
      multi: true,
    },
    {
      topic: 'meals',
      text: 'How is your meat or fish usually cooked?',
      why: 'Frying and heavy gravies slow digestion more than grilling or light curries.',
      options: ['Fried', 'Rich, oily gravy', 'Light curry', 'Grilled or baked'],
    },
  ],
};

export function questionsFor(diet: Diet): Question[] {
  return [...baseQuestions.slice(0, 4), ...dietQuestions[diet], ...baseQuestions.slice(4)];
}

export const adaptiveNote = 'Because you chose bloating, we added 2 questions about dal, rajma and dairy.';

export const reportScores = [
  { topic: 'meals', score: 52, note: 'Dinner after 9 pm on most days' },
  { topic: 'hydration', score: 64, note: 'About 1.5 litres a day' },
  { topic: 'sleep', score: 71, note: '6 to 7 hours, steady bedtime' },
  { topic: 'stress', score: 48, note: 'Work stress most days' },
  { topic: 'activity', score: 58, note: 'Walks 3 days a week' },
  { topic: 'symptoms', score: 55, note: 'Bloating after heavy meals' },
];

export const concerns = [
  { title: 'Late, heavy dinners', body: 'Moving dinner 2 hours earlier may ease bloating and acidity.', topic: 'meals' },
  { title: 'Low fibre variety', body: 'Your plate leans on refined atta and white rice. Add millets and seasonal veg.', topic: 'symptoms' },
  { title: 'Stress and eating on the go', body: 'A 10 minute unhurried lunch break helps digestion more than any supplement.', topic: 'stress' },
];

export interface Meal {
  time: string;
  name: string;
  items: string;
  kcal: number;
  nonVeg?: boolean;
}
const wake: Meal = { time: '7:00 am', name: 'Wake-up', items: 'Warm water with jeera, soaked methi seeds', kcal: 10 };
const mid: Meal = { time: '11:00 am', name: 'Mid-morning', items: 'Chaas with roasted jeera, a handful of almonds', kcal: 130 };
const snack: Meal = { time: '4:30 pm', name: 'Snack', items: 'Roasted makhana, ginger-fennel tea', kcal: 110 };

const dietPlans: Record<Diet, Meal[]> = {
  Vegetarian: [
    wake,
    { time: '8:30 am', name: 'Breakfast', items: 'Vegetable besan chilla, mint chutney, 1 bowl papaya', kcal: 320 },
    mid,
    { time: '1:00 pm', name: 'Lunch', items: '2 jowar rotis, moong dal, lauki sabzi, cucumber raita', kcal: 520 },
    snack,
    { time: '7:30 pm', name: 'Dinner', items: 'Vegetable khichdi with ghee, kachumber salad', kcal: 430 },
  ],
  'Non-vegetarian': [
    wake,
    { time: '8:30 am', name: 'Breakfast', items: 'Masala egg bhurji, 1 multigrain roti, mint chutney, 1 bowl papaya', kcal: 340, nonVeg: true },
    mid,
    { time: '1:00 pm', name: 'Lunch', items: 'Light chicken curry (skinless), 2 jowar rotis, lauki sabzi, cucumber raita', kcal: 540, nonVeg: true },
    snack,
    { time: '7:30 pm', name: 'Dinner', items: 'Grilled fish tikka (rohu or pomfret), vegetable khichdi, kachumber salad', kcal: 420, nonVeg: true },
  ],
};
export const dietPlanFor = (d: Diet) => dietPlans[d];

const baseSwaps = [
  { from: 'White rice at dinner', to: 'Foxtail millet or khichdi' },
  { from: 'Packaged namkeen', to: 'Roasted chana or makhana' },
  { from: 'Sweet tea, 3 cups', to: 'Ginger-fennel tea, 1 cup sweet' },
];
export const swapsFor = (d: Diet) =>
  d === 'Vegetarian' ? baseSwaps : [...baseSwaps, { from: 'Fried chicken or fish', to: 'Grilled, baked or a light curry' }];

// AI-Pilot [AAP-826]: mirrors content/feedback-questions.ts (kept in sync by tests/feedback-content-sync.test.ts)
const rated = (labels: string[]) => labels.map((label, i) => ({ label, rating: i + 1 }));
export const feedbackQs = [
  { id: 'satisfaction', q: 'Overall, how satisfied are you?', opts: rated(['Not at all satisfied', 'A little satisfied', 'Somewhat satisfied', 'Mostly satisfied', 'Very satisfied']) },
  { id: 'ease', q: 'How easy was it to finish the questions?', opts: rated(['Very hard to finish', 'Hard to finish', 'Okay to finish', 'Easy to finish', 'Very easy to finish']) },
  { id: 'relevance', q: 'How relevant were the questions to you?', opts: rated(['None were relevant', 'A few were relevant', 'Some were relevant', 'Most were relevant', 'All were relevant']) },
  { id: 'usefulness', q: 'How useful are the recommendations and diet plan?', opts: rated(['Not useful', 'A little useful', 'Somewhat useful', 'Useful', 'Very useful']) },
];

export const metrics = [
  { name: 'Assessment completion', value: '81%', detail: '34 of 42 who started reached the report', def: 'Sessions that reach the report divided by sessions that accept consent. Excludes team test sessions.' },
  { name: 'Report generation time', value: '38 s', detail: 'Median, 95th percentile 61 s', def: 'Seconds from the last answer to the report being ready, measured on the server.' },
  { name: 'Error rate', value: '2.4%', detail: '1 failed report in 42', def: 'Sessions that ended in a generation error divided by sessions that reached generation.' },
  { name: 'Satisfaction', value: '4.2 / 5', detail: '29 anonymous responses', def: 'Mean of the four-step overall satisfaction answer, mapped to 1 to 4 and scaled to 5.' },
];

export const gates = [
  { name: 'Privacy and legal review', owner: 'Legal or privacy professional', note: 'Confirms DPDP Act duties and consent wording', done: false },
  { name: 'Clinical and nutrition review', owner: 'Qualified professional, not yet named', note: 'Reviews question logic and safety guardrails', done: false },
  { name: 'AI provider retention check', owner: 'Engineering', note: 'Gemini API data use reviewed; real-user reports stay blocked', done: false },
  { name: 'Consent screen live', owner: 'Product', note: 'Explicit, before any question', done: true },
  { name: 'Safety guardrails in report', owner: 'Product', note: 'Disclaimers and see-a-doctor notices', done: true },
];

// Sessions started per day over the last two weeks (counts only).
export const dailySessions = [2, 3, 1, 4, 5, 3, 2, 6, 4, 3, 5, 7, 4, 3];

export const funnel = [
  { step: 'Accepted consent', n: 42 },
  { step: 'Finished profile', n: 40 },
  { step: 'Finished questions', n: 35 },
  { step: 'Report ready', n: 34 },
  { step: 'Downloaded PDF', n: 29 },
];
