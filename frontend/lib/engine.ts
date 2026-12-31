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

// AI-Pilot [AAP-850]: typed "Other" text per question ID; a key means Other is on, '' means not typed yet
export type OtherText = Record<string, string>;
export const OTHER_MAX = 200;

// AI-Pilot [AAP-850]: Other and options are exclusive; text null switches Other off
export function setOther(diet: Diet | null, answers: Answers, otherText: OtherText, questionId: string, text: string | null): { answers: Answers; otherText: OtherText } {
  const nextAnswers = { ...answers };
  const nextOther = { ...otherText };
  if (text === null) delete nextOther[questionId];
  else {
    delete nextAnswers[questionId];
    nextOther[questionId] = text;
  }
  const visible = new Set(visibleQuestions(diet, nextAnswers).map(q => q.id));
  const keep = <T,>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).filter(([id]) => visible.has(id)));
  return { answers: keep(nextAnswers), otherText: keep(nextOther) };
}

type ReportValue = string | string[] | { other: string };

// AI-Pilot [AAP-836, AAP-850]: POST /api/report answers; a list only for multi-select questions, { other } when typed
export function toReportRecord(diet: Diet | null, answers: Answers, otherText: OtherText = {}): Record<string, ReportValue> {
  return Object.fromEntries(
    visibleQuestions(diet, answers).flatMap((q): [string, ReportValue][] => {
      const typed = otherText[q.id]?.trim();
      if (typed) return [[q.id, { other: typed }]];
      return answers[q.id]?.length ? [[q.id, q.multi ? answers[q.id] : answers[q.id][0]]] : [];
    }),
  );
}

export function toReportAnswers(diet: Diet | null, answers: Answers): { questionId: string; optionId: string }[] {
  return visibleQuestions(diet, answers).flatMap(q => (answers[q.id] ?? []).map(optionId => ({ questionId: q.id, optionId })));
}
