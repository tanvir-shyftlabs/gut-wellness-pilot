import { z } from 'zod';
import { checkUnique, id, option, text } from './schemas';

// AI-Pilot [AAP-820]: post-report feedback MCQs, each option rated on a labelled 1-5 scale.
export const feedbackQuestionSchema = z
  .object({
    id,
    text,
    scale: z.object({ min: z.literal(1), max: z.literal(5), minLabel: text, maxLabel: text }),
    options: z.array(option.extend({ rating: z.number().int() })).length(5),
  })
  .superRefine((q, ctx) => {
    checkUnique(q.options.map(o => String(o.rating)), `rating in ${q.id}`, ctx);
    for (const o of q.options)
      if (o.rating < q.scale.min || o.rating > q.scale.max)
        ctx.addIssue({ code: 'custom', message: `rating ${o.rating} outside scale in ${q.id}` });
  });

export const feedbackQuestionsSchema = z.array(feedbackQuestionSchema).superRefine((qs, ctx) => {
  checkUnique(qs.map(q => q.id), 'feedback question id', ctx);
  checkUnique(qs.flatMap(q => q.options.map(o => o.id)), 'feedback option id', ctx);
});

const scale = (minLabel: string, maxLabel: string) => ({ min: 1, max: 5, minLabel, maxLabel });
const ratings = (qid: string, labels: string[]) => labels.map((label, i) => ({ id: `${qid}-${i + 1}`, label, rating: i + 1 }));

export const feedbackQuestions = feedbackQuestionsSchema.parse([
  {
    id: 'satisfaction',
    text: 'Overall, how satisfied are you?',
    scale: scale('Not at all', 'Very much'),
    options: ratings('satisfaction', ['Not at all satisfied', 'A little satisfied', 'Somewhat satisfied', 'Mostly satisfied', 'Very satisfied']),
  },
  {
    id: 'ease',
    text: 'How easy was it to finish the questions?',
    scale: scale('Very hard', 'Very easy'),
    options: ratings('ease', ['Very hard to finish', 'Hard to finish', 'Okay to finish', 'Easy to finish', 'Very easy to finish']),
  },
  {
    id: 'relevance',
    text: 'How relevant were the questions to you?',
    scale: scale('Not at all', 'Very much'),
    options: ratings('relevance', ['None were relevant', 'A few were relevant', 'Some were relevant', 'Most were relevant', 'All were relevant']),
  },
  {
    id: 'usefulness',
    text: 'How useful are the recommendations and diet plan?',
    scale: scale('Not at all', 'Very much'),
    options: ratings('usefulness', ['Not useful', 'A little useful', 'Somewhat useful', 'Useful', 'Very useful']),
  },
]);

export type FeedbackQuestion = z.infer<typeof feedbackQuestionSchema>;
