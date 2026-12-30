// AI-Pilot [AAP-824]: pure deterministic scoring and red-flag evaluation, driven only by content/.
import { ageBands, bmiBands, redFlags, scoringRules, questions } from '../../content/index';
import { dietPreferenceOptions } from '../../content/questions';
import type { Band } from '../../content/index';

export class InvalidAnswerError extends Error {
  readonly code = 'invalid_answer';
  constructor(detail: string) {
    super(`invalid_answer: ${detail}`);
    this.name = 'InvalidAnswerError';
  }
}

export interface ScoreInput {
  answers: { questionId: string; optionId: string }[];
  age: number;
  gender?: string;
  bmi: number;
  diet: string;
}

export interface ScoreResult {
  scores: Record<string, number>;
  redFlags: { id: string; text: string }[];
  ageBand: string;
  bmiBand: string;
  consultRequired: boolean;
}

const DOMAINS = ['meals', 'hydration', 'sleep', 'stress', 'activity', 'symptoms'] as const;

function band(value: number, bands: readonly Band[], what: string): string {
  const found = Number.isFinite(value) ? bands.find(b => value >= b.min && value < b.max) : undefined;
  if (!found) throw new InvalidAnswerError(`${what} out of range`);
  return found.id;
}

export function score({ answers, age, bmi, diet }: ScoreInput): ScoreResult {
  if (!dietPreferenceOptions.some(o => o.id === diet)) throw new InvalidAnswerError('unknown diet');
  const given = new Set<string>();
  for (const a of answers) {
    const q = questions.find(q => q.id === a?.questionId);
    if (!q) throw new InvalidAnswerError(`unknown question ${String(a?.questionId)}`);
    if (!q.options.some(o => o.id === a.optionId)) throw new InvalidAnswerError(`unknown option ${String(a.optionId)} on ${q.id}`);
    given.add(`${a.questionId}\u0000${a.optionId}`);
  }
  const has = (r: { questionId: string; optionId: string }) => given.has(`${r.questionId}\u0000${r.optionId}`);

  const scores: Record<string, number> = Object.fromEntries(DOMAINS.map(d => [d, 0]));
  for (const r of scoringRules) if (has(r)) scores[r.domain] += r.weight;

  const flags = redFlags.filter(f => f.when.every(has)).map(f => ({ id: f.id, text: f.message }));
  return {
    scores,
    redFlags: flags,
    ageBand: band(age, ageBands, 'age'),
    bmiBand: band(bmi, bmiBands, 'bmi'),
    consultRequired: flags.length > 0,
  };
}
