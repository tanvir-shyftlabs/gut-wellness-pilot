import { describe, expect, it } from 'vitest';
import { concernLevel, scoredTopics } from './scoreLabels';

// AI-Pilot [AAP-852]: concern label boundaries and scored-topic filtering
describe('concernLevel', () => {
  it('labels 0 as no concern, up to 2 as some, above 2 as worth attention', () => {
    expect(concernLevel(-1)).toBe('No concern');
    expect(concernLevel(0)).toBe('No concern');
    expect(concernLevel(1)).toBe('Some concern');
    expect(concernLevel(2)).toBe('Some concern');
    expect(concernLevel(3)).toBe('Worth attention');
  });
});

describe('scoredTopics', () => {
  it('keeps numeric scores of known topics in topic order and skips the rest', () => {
    const scores = { sleep: 3, unknown: 5, meals: 0, stress: 'x' } as unknown as Record<string, number>;
    expect(scoredTopics(scores)).toEqual([
      { id: 'meals', label: 'Meal timings', score: 0, level: 'No concern' },
      { id: 'sleep', label: 'Sleep', score: 3, level: 'Worth attention' },
    ]);
  });
});
