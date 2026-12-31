import { afterEach, describe, expect, it, vi } from 'vitest';
import { dietPreferenceId } from '../question-bank';
import { visibleQuestions } from './engine';
import { postReport, ReportError, toReportBody, type ReportBody } from './report';

// AI-Pilot [AAP-836, AAP-851]: request mapping and per-status error mapping for POST /api/report
const sessionId = '5b0f0c8e-2a51-4a59-9b0a-3f3d8a0c1e11';
const basics = { age: 34, gender: 'Another gender', heightCm: 172, weightKg: 74 };
const vegAnswers = {
  'largest-meal': ['largest-meal-lunch'],
  'water-intake': ['water-1-2l'],
  'sleep-hours': ['sleep-7-8h'],
  'veg-protein-foods': ['veg-protein-dal', 'veg-protein-eggless'],
  'stress-days': ['stress-rarely'],
  'activity-days': ['activity-5-plus-days'],
  'weekly-symptoms': ['symptom-none'],
  'health-conditions': ['condition-none'],
};

describe('toReportBody', () => {
  it('maps gender, diet and BMI to the API enums and numbers', () => {
    const body = toReportBody({ sessionId, basics, diet: 'Vegetarian', answers: vegAnswers })!;
    expect(body.sessionId).toBe(sessionId);
    expect(body.basics).toEqual({ age: 34, gender: 'other', bmi: 25 });
    expect(body.diet).toBe('vegetarian');
    expect(toReportBody({ sessionId, basics: { ...basics, gender: 'Prefer not to say' }, diet: 'Non-vegetarian', answers: {} })).toMatchObject({
      basics: { gender: 'prefer_not_to_say' },
      diet: 'non-vegetarian',
    });
  });

  it('sends a string for single-select and a list only for multi-select questions', () => {
    const { answers } = toReportBody({ sessionId, basics, diet: 'Vegetarian', answers: vegAnswers })!;
    expect(answers['largest-meal']).toBe('largest-meal-lunch');
    expect(answers['veg-protein-foods']).toEqual(['veg-protein-dal', 'veg-protein-eggless']);
    expect(answers['weekly-symptoms']).toEqual(['symptom-none']);
  });

  it('answers exactly the visible questions, without the diet preference (backend toEntries count check)', () => {
    const { answers } = toReportBody({ sessionId, basics, diet: 'Vegetarian', answers: { ...vegAnswers, 'nonveg-cooking-method': ['cooking-fried'] } })!;
    expect(Object.keys(answers).sort()).toEqual(visibleQuestions('Vegetarian', vegAnswers).map(q => q.id).sort());
    expect(answers).not.toHaveProperty(dietPreferenceId);
    expect(answers).not.toHaveProperty('nonveg-cooking-method');
  });

  // AI-Pilot [AAP-850]: typed answers go as { other }; blank text is not sent
  it('sends a typed answer as { other } and drops blank typed text', () => {
    const rest = Object.fromEntries(Object.entries(vegAnswers).filter(([id]) => id !== 'water-intake' && id !== 'sleep-hours'));
    const { answers } = toReportBody({ sessionId, basics, diet: 'Vegetarian', answers: rest, otherText: { 'water-intake': ' 3 glasses ', 'sleep-hours': ' ' } })!;
    expect(answers['water-intake']).toEqual({ other: '3 glasses' });
    expect(answers).not.toHaveProperty('sleep-hours');
  });

  it('returns null when the session is incomplete', () => {
    expect(toReportBody({ sessionId, basics, diet: null, answers: vegAnswers })).toBeNull();
    expect(toReportBody({ sessionId, basics: { ...basics, age: null }, diet: 'Vegetarian', answers: vegAnswers })).toBeNull();
    expect(toReportBody({ sessionId, basics: { ...basics, heightCm: null }, diet: 'Vegetarian', answers: vegAnswers })).toBeNull();
    expect(toReportBody({ sessionId, basics: { ...basics, weightKg: null }, diet: 'Vegetarian', answers: vegAnswers })).toBeNull();
  });
});

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const report = {
  contentVersion: '0.1.0',
  scores: { meals: 0, hydration: 2 },
  redFlags: [],
  concerns: ['Drink more water'],
  dietPlan: { label: 'Vegetarian plan', days: [{ day: 1, meals: [{ name: 'Breakfast', items: ['Poha'], nonVeg: false }] }] },
  lifestyle: ['Walk after meals'],
  disclaimer: 'Not medical advice.',
};
const body: ReportBody = { sessionId, basics: { age: 34, gender: 'male', bmi: 25 }, diet: 'vegetarian', answers: {} };

async function errorFor(res: () => Promise<Response>): Promise<ReportError> {
  vi.stubGlobal('fetch', vi.fn(res));
  return postReport(body).then(() => { throw new Error('expected a ReportError'); }, e => e as ReportError);
}

describe('postReport', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('posts JSON without credentials and resolves the report on 200', async () => {
    const f = vi.fn(async () => json(200, report));
    vi.stubGlobal('fetch', f);
    await expect(postReport(body)).resolves.toEqual(report);
    expect(f).toHaveBeenCalledWith('/api/report', expect.objectContaining({ method: 'POST', credentials: 'omit', body: JSON.stringify(body) }));
  });

  it('maps 429 with its scope', async () => {
    expect(await errorFor(async () => json(429, { error: 'rate_limited', scope: 'global' }))).toMatchObject({ status: 429, code: 'rate_limited', scope: 'global' });
    expect(await errorFor(async () => json(429, { error: 'rate_limited', scope: 'session' }))).toMatchObject({ status: 429, scope: 'session' });
  });

  it('maps 503, 502 and 400 with their codes', async () => {
    expect(await errorFor(async () => json(503, { error: 'reports_disabled' }))).toMatchObject({ status: 503, code: 'reports_disabled' });
    expect(await errorFor(async () => json(502, { error: 'generation_failed' }))).toMatchObject({ status: 502, code: 'generation_failed' });
    expect(await errorFor(async () => json(400, { error: 'invalid_input' }))).toMatchObject({ status: 400, code: 'invalid_input' });
  });

  it('maps a network failure and a malformed 200 to status 0', async () => {
    expect(await errorFor(async () => { throw new TypeError('offline'); })).toMatchObject({ status: 0 });
    expect(await errorFor(async () => json(200, { scores: {} }))).toMatchObject({ status: 0 });
    // AI-Pilot [AAP-853]: an old flat meals list is rejected
    expect(await errorFor(async () => json(200, { ...report, dietPlan: { label: 'Plan', meals: [] } }))).toMatchObject({ status: 0 });
    expect(await errorFor(async () => new Response('not json', { status: 200 }))).toMatchObject({ status: 0 });
  });
});
