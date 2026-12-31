// AI-Pilot [AAP-820]: schema and integrity tests for the shared content module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as content from '../content/index';
import { dietPreference } from '../content/questions';
import { EMAIL_PATTERN } from '../content/schemas';

const {
  questions,
  scoringRules,
  redFlags,
  disclaimer,
  consentNotice,
  withdrawalText,
  references,
  feedbackQuestions,
  launchGates,
  CONTENT_VERSION,
} = content;

const answerable = [dietPreference, ...questions];
const hasAnswer = (questionId: string, optionId: string) =>
  answerable.some(q => q.id === questionId && q.options.some(o => o.id === optionId));

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
}

const CONTRACT = ['questions', 'scoringRules', 'redFlags', 'disclaimer', 'consentNotice', 'withdrawalText', 'dietKeywords', 'references', 'feedbackQuestions', 'launchGates', 'CONTENT_VERSION'] as const;

test('exports the contract names', () => {
  for (const name of CONTRACT) assert.ok(name in content, name);
});

test('option ids are unique within each question and across the bank', () => {
  const ids = answerable.flatMap(q => q.options.map(o => o.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(answerable.map(q => q.id)).size, answerable.length);
});

test('every branch target exists', () => {
  for (const q of questions) if (q.showWhen) assert.ok(hasAnswer(q.showWhen.questionId, q.showWhen.optionId), q.id);
});

test('every scoring rule and red flag references an existing option', () => {
  for (const r of scoringRules) assert.ok(hasAnswer(r.questionId, r.optionId), r.id);
  for (const f of redFlags) for (const w of f.when) assert.ok(hasAnswer(w.questionId, w.optionId), f.id);
});

test('nine questions with diet branches', () => {
  assert.equal(questions.length, 9);
  const cooking = questions.find(q => q.id === 'nonveg-cooking-method');
  assert.deepEqual(cooking?.showWhen, { questionId: 'diet-preference', optionId: 'non-vegetarian' });
  const protein = questions.find(q => q.id === 'veg-protein-foods');
  assert.deepEqual(protein?.showWhen, { questionId: 'diet-preference', optionId: 'vegetarian' });
  assert.ok(protein?.options.some(o => o.label === 'Eggless'));
});

test('all six launch gates are pending', () => {
  assert.deepEqual(launchGates.map(g => g.id), ['clinical', 'legal', 'privacy-mailbox-residency', 'security', 'per-ip-decision', 'product-owner-release']);
  for (const g of launchGates) assert.equal(g.status, 'pending', g.id);
});

test('clinical content stays draft while any gate is pending', () => {
  assert.ok(launchGates.some(g => g.status === 'pending'));
  const clinical = [disclaimer, disclaimer.consultProfessional, consentNotice, withdrawalText, ...references, ...questions];
  for (const item of clinical) assert.equal(item.reviewStatus, 'draft');
});

test('no content string contains an email address', () => {
  const all = strings([dietPreference, ...CONTRACT.map(name => content[name])]);
  assert.ok(all.length > 50);
  for (const s of all) assert.doesNotMatch(s, EMAIL_PATTERN);
  assert.ok(consentNotice.text.join(' ').includes('{privacyEmail}'));
  assert.ok(withdrawalText.text.join(' ').includes('{privacyEmail}'));
  assert.equal(withdrawalText.acknowledgeWithinHours, 24);
  assert.equal(withdrawalText.completeWithinHours, 72);
});

test('feedback questions use a labelled 1-5 scale', () => {
  for (const q of feedbackQuestions) {
    assert.deepEqual(q.options.map(o => o.rating), [1, 2, 3, 4, 5]);
    assert.ok(q.scale.minLabel && q.scale.maxLabel);
  }
});

test('CONTENT_VERSION is a non-empty semver string', () => {
  assert.match(CONTENT_VERSION, /^\d+\.\d+\.\d+/);
});

test('schemas reject bad data', () => {
  const dupOption = structuredClone(questions);
  dupOption[1].options[0].id = dupOption[0].options[0].id;
  assert.equal(content.questionsSchema.safeParse(dupOption).success, false);

  const badBranch = structuredClone(questions);
  badBranch[0].showWhen = { questionId: 'diet-preference', optionId: 'pescatarian' };
  assert.equal(content.questionsSchema.safeParse(badBranch).success, false);

  assert.equal(content.scoringRulesSchema.safeParse([{ ...scoringRules[0], optionId: 'no-such-option' }]).success, false);

  const approvedNoApprover = { ...launchGates[0], status: 'approved' };
  assert.equal(content.launchGateSchema.safeParse(approvedNoApprover).success, false);
  assert.equal(content.launchGateSchema.safeParse({ ...approvedNoApprover, approver: 'Dr A', approvedOn: '2027-01-15' }).success, true);

  const withEmail = { ...consentNotice, text: ['Write to someone@example.com'] };
  assert.equal(content.consentNoticeSchema.safeParse(withEmail).success, false);
});

// AI-Pilot [AAP-851]: stress and activity are draft single-choice questions asked before symptoms.
test('stress and activity questions are shown to both diets before symptoms', () => {
  const symptomsAt = questions.findIndex(q => q.id === 'weekly-symptoms');
  for (const [id, topic] of [['stress-days', 'stress'], ['activity-days', 'activity']]) {
    const i = questions.findIndex(q => q.id === id);
    const q = questions[i];
    assert.ok(q, id);
    assert.equal(q.topic, topic);
    assert.equal(q.multi, undefined);
    assert.equal(q.showWhen, undefined);
    assert.equal(q.reviewStatus, 'draft');
    assert.equal(q.options.length, 4);
    assert.ok(i < symptomsAt, id);
  }
});

// AI-Pilot [AAP-824]: age and BMI bands must be contiguous and cover the valid range.
test('age and BMI bands are contiguous and cover the valid range', () => {
  for (const [bands, lo, hi] of [[content.ageBands, 18, 100], [content.bmiBands, 10, 60]] as const) {
    assert.equal(bands[0].min, lo);
    assert.ok(bands[bands.length - 1].max > hi);
    bands.slice(1).forEach((b, i) => assert.equal(b.min, bands[i].max));
  }
});
