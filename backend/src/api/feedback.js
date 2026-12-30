const { z } = require('zod');
const { loadConfig } = require('../lib/config');
const { readJson } = require('../lib/body');
const { getFirestore, isConfigured, notConfigured } = require('../lib/firestore');
const { incrementCapped, incrementDaily } = require('../lib/counters');
const { dayKey } = require('../lib/day');
const { FEEDBACK_QUESTION_IDS, CONTENT_VERSION } = require('../lib/feedback-content');

// AI-Pilot [AAP-826]: strict body schema; partialRecord so one rating is enough
const bodySchema = z.strictObject({
  ratings: z
    .partialRecord(z.enum(FEEDBACK_QUESTION_IDS), z.number().int().min(1).max(5))
    .refine((r) => Object.keys(r).length > 0),
});

function reply(res, status, body) {
  res.writeHead(status, body ? { 'Content-Type': 'application/json' } : {});
  res.end(body ? JSON.stringify(body) : undefined);
}

// AI-Pilot [AAP-826]: anonymous POST /api/feedback; 503 -> 400 -> 429 -> write -> 204
async function handleFeedback(req, res) {
  if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
  const config = loadConfig();
  if (!config.REAL_USER_TESTING_ENABLED && !config.SYNTHETIC_MODE) return reply(res, 503, { error: 'pilot_closed' });
  if (!isConfigured()) return notConfigured(res);

  let body;
  try {
    body = await readJson(req);
  } catch (err) {
    if (err && err.code === 'invalid_json') return reply(res, 400, { error: 'invalid_input' });
    throw err;
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return reply(res, 400, { error: 'invalid_input' });

  const expireAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  const cap = await incrementCapped(`feedback-${dayKey()}`, config.FEEDBACK_DAILY_CAP, expireAt);
  if (!cap.allowed) {
    await incrementDaily('cap_hits_global');
    return reply(res, 429, { error: 'feedback_cap_reached' });
  }

  // explicit literal: never spread the request body into the stored doc
  await getFirestore().collection('feedback').add({
    day: dayKey(),
    contentVersion: CONTENT_VERSION,
    ratings: parsed.data.ratings,
  });
  return reply(res, 204);
}

module.exports = { handleFeedback };
