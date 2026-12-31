import { topics } from '@/data';

// AI-Pilot [AAP-836, AAP-852]: API scores are raw concern points per topic (positive = more concern), not 0-100; shared by report screen and PDF
// ponytail: one display ceiling for every topic; switch to per-topic maxima once clinical review fixes the weights
const SCORE_MAX = 6;
export const concernShare = (score: number) => Math.min(Math.max(score / SCORE_MAX, 0), 1);
export const concernLevel = (score: number) => (score <= 0 ? 'No concern' : score <= 2 ? 'Some concern' : 'Worth attention');

// AI-Pilot [AAP-852]: scored topics in display order, with their text concern label
export function scoredTopics(scores: Record<string, number>) {
  return topics
    .filter(t => typeof scores[t.id] === 'number')
    .map(t => ({ id: t.id, label: t.label, score: scores[t.id], level: concernLevel(scores[t.id]) }));
}
