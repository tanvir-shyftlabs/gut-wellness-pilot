// AI-Pilot [AAP-833]: frontend question bank mirrors content/questions.ts, and engine output is accepted by score()
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { questions } from '../content/questions';
import { questions as bank } from '../frontend/question-bank';
import { setAnswer, toReportAnswers, visibleQuestions } from '../frontend/lib/engine';
import { score } from '../backend/lib/scoring';

test('frontend question bank matches content', () => {
  assert.deepEqual(bank, questions.map(({ reviewStatus: _r, ...q }) => q));
});

test('engine answers for each diet pass score()', () => {
  for (const [diet, id] of [['Vegetarian', 'vegetarian'], ['Non-vegetarian', 'non-vegetarian']] as const) {
    let a = {};
    for (const q of visibleQuestions(diet, a)) a = setAnswer(diet, a, q.id, q.multi ? q.options.slice(0, 2).map(o => o.id) : [q.options[0].id]);
    assert.doesNotThrow(() => score({ answers: toReportAnswers(diet, a), age: 30, bmi: 22, diet: id }));
  }
});
