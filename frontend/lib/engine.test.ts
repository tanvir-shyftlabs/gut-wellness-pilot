import { describe, expect, it } from 'vitest';
import { questions } from '../../content/questions';
import { score } from '../../backend/lib/scoring';
import { setAnswer, toReportAnswers, visibleQuestions } from './engine';

// AI-Pilot [AAP-833]: diet branching, default and recompute tests
const ids = (d: Parameters<typeof visibleQuestions>[0]) => visibleQuestions(d, {}).map(q => q.id);

describe('engine', () => {
  it('non-vegetarian sees cooking method, not protein foods', () => {
    expect(ids('Non-vegetarian')).toContain('nonveg-cooking-method');
    expect(ids('Non-vegetarian')).not.toContain('veg-protein-foods');
  });

  it('vegetarian sees protein foods with Eggless, not cooking method', () => {
    expect(ids('Vegetarian')).toContain('veg-protein-foods');
    expect(ids('Vegetarian')).not.toContain('nonveg-cooking-method');
    expect(questions.find(q => q.id === 'veg-protein-foods')!.options.map(o => o.id)).toContain('veg-protein-eggless');
  });

  it('null diet uses the vegetarian branch', () => {
    expect(ids(null)).toEqual(ids('Vegetarian'));
  });

  it('changing diet drops the other branch answer', () => {
    const a = setAnswer('Vegetarian', {}, 'veg-protein-foods', ['veg-protein-dal']);
    expect(a['veg-protein-foods']).toEqual(['veg-protein-dal']);
    expect(setAnswer('Non-vegetarian', a, 'water-intake', ['water-1-2l'])['veg-protein-foods']).toBeUndefined();
    expect(toReportAnswers('Non-vegetarian', a)).toEqual([]);
  });

  it('report answers pass score()', () => {
    let a = {};
    for (const q of visibleQuestions('Non-vegetarian', a)) a = setAnswer('Non-vegetarian', a, q.id, q.multi ? q.options.slice(0, 2).map(o => o.id) : [q.options[0].id]);
    const flat = toReportAnswers('Non-vegetarian', a);
    expect(flat.length).toBeGreaterThan(visibleQuestions('Non-vegetarian', a).length);
    expect(() => score({ answers: flat, age: 30, bmi: 22, diet: 'non-vegetarian' })).not.toThrow();
  });
});
