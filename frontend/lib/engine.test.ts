import { describe, expect, it } from 'vitest';
import { questions } from '../question-bank';
import { setAnswer, setOther, toReportAnswers, toReportRecord, visibleQuestions } from './engine';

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

  it('report answers flatten to one entry per option', () => {
    let a = {};
    for (const q of visibleQuestions('Non-vegetarian', a)) a = setAnswer('Non-vegetarian', a, q.id, q.multi ? q.options.slice(0, 2).map(o => o.id) : [q.options[0].id]);
    expect(toReportAnswers('Non-vegetarian', a).length).toBeGreaterThan(visibleQuestions('Non-vegetarian', a).length);
  });

  // AI-Pilot [AAP-850]: typed "Other" answers are exclusive with options and never scored
  it('Other clears options, and picking an option again clears the text', () => {
    const a = setAnswer('Vegetarian', {}, 'weekly-symptoms', ['symptom-bloating', 'symptom-gas']);
    const on = setOther('Vegetarian', a, {}, 'weekly-symptoms', '');
    expect(on.answers['weekly-symptoms']).toBeUndefined();
    expect(on.otherText).toEqual({ 'weekly-symptoms': '' });
    const off = setOther('Vegetarian', on.answers, { 'weekly-symptoms': 'sometimes' }, 'weekly-symptoms', null);
    expect(off.otherText).toEqual({});
  });

  it('drops typed answers for questions that are no longer visible', () => {
    const { answers, otherText } = setOther('Vegetarian', {}, {}, 'veg-protein-foods', 'paneer');
    expect(otherText).toEqual({ 'veg-protein-foods': 'paneer' });
    expect(setOther('Non-vegetarian', answers, otherText, 'water-intake', 'lots').otherText).toEqual({ 'water-intake': 'lots' });
  });

  it('report record sends trimmed { other }, skips blank text, and scoring ignores typed answers', () => {
    const a = setAnswer('Vegetarian', {}, 'largest-meal', ['largest-meal-lunch']);
    const record = toReportRecord('Vegetarian', a, { 'water-intake': '  about 2 litres ', 'sleep-hours': '   ' });
    expect(record['water-intake']).toEqual({ other: 'about 2 litres' });
    expect(record).not.toHaveProperty('sleep-hours');
    expect(record['largest-meal']).toBe('largest-meal-lunch');
    expect(toReportAnswers('Vegetarian', a)).toEqual([{ questionId: 'largest-meal', optionId: 'largest-meal-lunch' }]);
  });
});
