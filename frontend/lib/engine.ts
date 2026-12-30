import { dietPreferenceId, questions, type BankQuestion } from '../question-bank';
import type { Diet } from '@/data';

// AI-Pilot [AAP-833]: pure diet-branched question selection; answers are option IDs per question ID
export type Answers = Record<string, string[]>;

const dietOptionId = (diet: Diet | null): string => (diet === 'Non-vegetarian' ? 'non-vegetarian' : 'vegetarian');

export function visibleQuestions(diet: Diet | null, answers: Answers): BankQuestion[] {
  const known: Answers = { ...answers, [dietPreferenceId]: [dietOptionId(diet)] };
  return questions.filter(q => !q.showWhen || known[q.showWhen.questionId]?.includes(q.showWhen.optionId));
}

// Drops answers for questions that are no longer visible, so stale branches never reach the report.
export function setAnswer(diet: Diet | null, answers: Answers, questionId: string, optionIds: string[]): Answers {
  const next = { ...answers, [questionId]: optionIds };
  const visible = new Set(visibleQuestions(diet, next).map(q => q.id));
  return Object.fromEntries(Object.entries(next).filter(([id]) => visible.has(id)));
}

// AI-Pilot [AAP-836]: POST /api/report answers; a list only for multi-select questions
export function toReportRecord(diet: Diet | null, answers: Answers): Record<string, string | string[]> {
  return Object.fromEntries(
    visibleQuestions(diet, answers)
      .filter(q => answers[q.id]?.length)
      .map(q => [q.id, q.multi ? answers[q.id] : answers[q.id][0]]),
  );
}

export function toReportAnswers(diet: Diet | null, answers: Answers): { questionId: string; optionId: string }[] {
  return visibleQuestions(diet, answers).flatMap(q => (answers[q.id] ?? []).map(optionId => ({ questionId: q.id, optionId })));
}
