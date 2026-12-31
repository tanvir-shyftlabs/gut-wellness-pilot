const { z } = require('zod');
const { loadConfig } = require('../lib/config');
const { readJson } = require('../lib/body');
const { score, questions, dietPreference, dietPreferenceOptions, disclaimer, CONTENT_VERSION } = require('../../dist/core.cjs');
const { idToText, buildPrompt } = require('../lib/prompt');
// AI-Pilot [AAP-849]: Gemini report generation
const gemini = require('../lib/gemini');
const { outputSchema, checkDiet } = require('../lib/report-guard');
// AI-Pilot [AAP-834]: kill switch, daily caps and report metrics
const { isConfigured, notConfigured } = require('../lib/firestore');
const { incrementDaily } = require('../lib/counters');
const { reportsEnabled, reserveReportSlot, durationField } = require('../lib/report-limits');
const { log } = require('../lib/logger');
// AI-Pilot [AAP-837]: optional per-IP limit
const { reserveIpSlot } = require('../lib/ip-limit');

const MAX_ATTEMPTS = 2;
const optionId = z.string().max(64);
// AI-Pilot [AAP-850]: participant-typed answer, 1-200 chars after trimming
const typedAnswer = z.strictObject({ other: z.string().trim().min(1).max(200) });

// AI-Pilot [AAP-830, AAP-850]: strict body; answers are option ids (a list only for multi-select questions) or { other }
const bodySchema = z.strictObject({
  sessionId: z.uuid(),
  basics: z.strictObject({
    age: z.number().int().min(18).max(100),
    gender: z.enum(['female', 'male', 'other', 'prefer_not_to_say']),
    bmi: z.number().min(10).max(60),
  }),
  diet: z.enum(dietPreferenceOptions.map((o) => o.id)),
  answers: z.record(z.string().max(64), z.union([optionId, z.array(optionId).min(1).max(10), typedAnswer])),
});

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

// AI-Pilot [AAP-834]: a metric write failure is logged, never turns the reply into a 500
async function metric(field) {
  try {
    await incrementDaily(field);
  } catch {
    log({ severity: 'ERROR', route: '/api/report', method: 'POST', errorCode: 'metric_write_failed' });
  }
}

// AI-Pilot [AAP-830, AAP-850]: answers must cover exactly the questions shown; typed answers never reach score()
function toEntries(answers, diet) {
  const chosen = { ...answers, [dietPreference.id]: diet };
  const picked = (questionId) => [].concat(chosen[questionId] ?? []);
  const shown = questions.filter((q) => !q.showWhen || picked(q.showWhen.questionId).includes(q.showWhen.optionId));
  const keys = Object.keys(answers);
  if (keys.length !== shown.length || !shown.every((q) => Object.prototype.hasOwnProperty.call(answers, q.id))) return null;
  const entries = [];
  const typed = [];
  for (const q of shown) {
    const value = answers[q.id];
    if (typeof value === 'object' && !Array.isArray(value)) {
      typed.push({ questionId: q.id, text: value.other });
      continue;
    }
    const ids = Array.isArray(value) ? value : [value];
    if (Array.isArray(value) && !q.multi) return null;
    if (new Set(ids).size !== ids.length) return null;
    if (!ids.every((id) => q.options.some((o) => o.id === id))) return null;
    for (const id of ids) entries.push({ questionId: q.id, optionId: id });
  }
  return { entries, typed };
}

// AI-Pilot [AAP-830, AAP-834, AAP-837, AAP-849]: POST /api/report; 503 -> 429 ip (flag-gated) -> 400 -> score -> 429 slot -> Gemini generate+guard (2 calls max) -> 200 | 502
async function handleReport(req, res, deps = { generate: gemini.generate }) {
  if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
  const config = loadConfig();
  if (!config.REAL_USER_TESTING_ENABLED && !config.SYNTHETIC_MODE) return reply(res, 503, { error: 'pilot_closed' });
  // AI-Pilot [AAP-849]: real health answers never go to Gemini; a missing key or model fails before any slot
  if (!config.AI_FAKE && config.REAL_USER_TESTING_ENABLED) {
    log({ severity: 'WARNING', route: '/api/report', method: 'POST', status: 503, errorCode: 'ai_blocked_real_users' });
    return reply(res, 503, { error: 'ai_blocked_real_users' });
  }
  if (!gemini.isAiConfigured(config)) return reply(res, 503, { error: 'not_configured' });
  // caps need Firestore, so fail closed without it; kill switch is read before the body
  if (!isConfigured()) return notConfigured(res);
  if (!(await reportsEnabled())) return reply(res, 503, { error: 'reports_disabled' });

  // AI-Pilot [AAP-837]: per-IP bound before the body is read or any slot is used
  if (!(await reserveIpSlot(req, config)).allowed) {
    await metric('cap_hits_ip');
    log({ severity: 'WARNING', route: '/api/report', method: 'POST', status: 429, errorCode: 'cap_ip' });
    return reply(res, 429, { error: 'rate_limited', scope: 'ip' });
  }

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
  const answered = toEntries(answers, diet);
  if (!answered) return reply(res, 400, { error: 'invalid_input' });
  const { entries, typed } = answered;

  let result;
  try {
    result = score({ answers: entries, age: basics.age, gender: basics.gender, bmi: basics.bmi, diet });
  } catch (err) {
    if (err && err.code === 'invalid_answer') return reply(res, 400, { error: 'invalid_input' });
    throw err;
  }

  // AI-Pilot [AAP-834]: reserve the slot before the model call; a failed generation keeps it
  const slot = await reserveReportSlot(config, parsed.data.sessionId);
  if (!slot.allowed) {
    await metric(slot.scope === 'session' ? 'cap_hits_session' : 'cap_hits_global');
    log({ severity: 'WARNING', route: '/api/report', method: 'POST', status: 429, errorCode: slot.scope === 'session' ? 'cap_session' : 'cap_global' });
    return reply(res, 429, { error: 'rate_limited', scope: slot.scope });
  }
  const t0 = Date.now();

  const prompt = buildPrompt({
    ageBand: result.ageBand,
    bmiBand: result.bmiBand,
    diet,
    answerTexts: idToText(entries, typed),
    scores: result.scores,
    redFlags: result.redFlags,
  });
  // AI-Pilot [AAP-849]: at most MAX_ATTEMPTS calls; prev picks the fallback model; logs carry only model, status, reason
  let output;
  let prev;
  for (let attempt = 0; attempt < MAX_ATTEMPTS && !output; attempt++) {
    const model = gemini.pickModel(config, prev);
    try {
      const checked = outputSchema.safeParse(await deps.generate(prompt, config, { attempt, prev }));
      if (checked.success) output = checkDiet(checked.data, diet);
      else prev = { model, reason: 'bad format' };
    } catch (err) {
      // expected generation or diet failures retry, then 502 below; anything else is a bug
      if (!err || (err.code !== 'generation_failed' && err.code !== 'diet_mismatch')) throw err;
      prev = err.code === 'diet_mismatch' ? { model, reason: 'diet mismatch' } : { model: err.model ?? model, status: err.status, reason: err.reason };
    }
    if (!output) {
      const errorCode = prev.reason === 'diet mismatch' ? 'diet_mismatch' : 'generation_failed';
      log({ severity: 'WARNING', route: '/api/report', method: 'POST', errorCode, model: prev.model, status: prev.status, reason: prev.reason });
    }
  }
  // AI-Pilot [AAP-834]: outcome and duration bucket for every attempted report
  await metric(output ? 'reports_ok' : 'reports_failed');
  await metric(durationField(Date.now() - t0));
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
