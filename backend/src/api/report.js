const { z } = require('zod');
const { loadConfig } = require('../lib/config');
const { readJson } = require('../lib/body');
const { score, questions, dietPreference, dietPreferenceOptions, disclaimer, CONTENT_VERSION } = require('../../dist/core.cjs');
const { idToText, buildPrompt } = require('../lib/prompt');
const vertex = require('../lib/vertex');
const { outputSchema, checkDiet } = require('../lib/report-guard');

const MAX_ATTEMPTS = 2;
const optionId = z.string().max(64);

// AI-Pilot [AAP-830]: strict body; answers are option ids (a list only for multi-select questions)
const bodySchema = z.strictObject({
  sessionId: z.uuid(),
  basics: z.strictObject({
    age: z.number().int().min(18).max(100),
    gender: z.enum(['female', 'male', 'other', 'prefer_not_to_say']),
    bmi: z.number().min(10).max(60),
  }),
  diet: z.enum(dietPreferenceOptions.map((o) => o.id)),
  answers: z.record(z.string().max(64), z.union([optionId, z.array(optionId).min(1).max(10)])),
});

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

// AI-Pilot [AAP-830]: answers must cover exactly the questions shown for this diet branch
function toEntries(answers, diet) {
  const chosen = { ...answers, [dietPreference.id]: diet };
  const picked = (questionId) => [].concat(chosen[questionId] ?? []);
  const shown = questions.filter((q) => !q.showWhen || picked(q.showWhen.questionId).includes(q.showWhen.optionId));
  const keys = Object.keys(answers);
  if (keys.length !== shown.length || !shown.every((q) => Object.prototype.hasOwnProperty.call(answers, q.id))) return null;
  const entries = [];
  for (const q of shown) {
    const value = answers[q.id];
    const ids = Array.isArray(value) ? value : [value];
    if (Array.isArray(value) && !q.multi) return null;
    if (new Set(ids).size !== ids.length) return null;
    if (!ids.every((id) => q.options.some((o) => o.id === id))) return null;
    for (const id of ids) entries.push({ questionId: q.id, optionId: id });
  }
  return entries;
}

// AI-Pilot [AAP-830]: POST /api/report; 503 -> 400 -> score -> generate+guard (2 tries) -> 200 | 502
async function handleReport(req, res, deps = { generate: vertex.generate }) {
  if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
  const config = loadConfig();
  if (!config.REAL_USER_TESTING_ENABLED && !config.SYNTHETIC_MODE) return reply(res, 503, { error: 'pilot_closed' });

  let body;
  try {
    body = await readJson(req);
  } catch (err) {
    if (err && err.code === 'invalid_json') return reply(res, 400, { error: 'invalid_input' });
    throw err;
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return reply(res, 400, { error: 'invalid_input' });
  const { basics, diet, answers } = parsed.data;
  const entries = toEntries(answers, diet);
  if (!entries) return reply(res, 400, { error: 'invalid_input' });

  let result;
  try {
    result = score({ answers: entries, age: basics.age, gender: basics.gender, bmi: basics.bmi, diet });
  } catch (err) {
    if (err && err.code === 'invalid_answer') return reply(res, 400, { error: 'invalid_input' });
    throw err;
  }

  const prompt = buildPrompt({
    ageBand: result.ageBand,
    bmiBand: result.bmiBand,
    diet,
    answerTexts: idToText(entries),
    scores: result.scores,
    redFlags: result.redFlags,
  });
  let output;
  for (let attempt = 0; attempt < MAX_ATTEMPTS && !output; attempt++) {
    try {
      const checked = outputSchema.safeParse(await deps.generate(prompt, config));
      if (checked.success) output = checkDiet(checked.data, diet);
    } catch (err) {
      // expected generation or diet failures retry, then 502 below; anything else is a bug
      if (!err || (err.code !== 'generation_failed' && err.code !== 'diet_mismatch')) throw err;
    }
  }
  if (!output) return reply(res, 502, { error: 'generation_failed' });

  // field order is the order screens render; scores and red flags come only from score()
  return reply(res, 200, {
    contentVersion: CONTENT_VERSION,
    scores: result.scores,
    redFlags: result.redFlags,
    ...(result.consultRequired ? { consultText: disclaimer.consultProfessional.text.join(' ') } : {}),
    concerns: output.concerns,
    dietPlan: output.dietPlan,
    lifestyle: output.lifestyle,
    disclaimer: disclaimer.text.join(' '),
  });
}

module.exports = { handleReport };
