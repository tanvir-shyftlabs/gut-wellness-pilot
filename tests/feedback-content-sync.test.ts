// AI-Pilot [AAP-826]: backend and frontend mirrors of the feedback content stay in sync
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { feedbackQuestions } from '../content/feedback-questions';
import { CONTENT_VERSION } from '../content/version';
import { feedbackQs } from '../frontend/data';

const require = createRequire(import.meta.url);
const backend = require('../backend/src/lib/feedback-content.js');

test('backend mirror matches content ids and version', () => {
  assert.deepEqual(backend.FEEDBACK_QUESTION_IDS, feedbackQuestions.map(q => q.id));
  assert.equal(backend.CONTENT_VERSION, CONTENT_VERSION);
});

test('frontend feedbackQs matches content ids, labels and ratings', () => {
  assert.deepEqual(
    feedbackQs.map(q => ({ id: q.id, q: q.q, opts: q.opts })),
    feedbackQuestions.map(q => ({ id: q.id, q: q.text, opts: q.options.map(o => ({ label: o.label, rating: o.rating })) })),
  );
});
