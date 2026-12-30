const { GoogleGenAI, Type, ThinkingLevel } = require('@google/genai');

// AI-Pilot [AAP-849]: per-call limit; the call is aborted, not just abandoned
const REQUEST_TIMEOUT_MS = 45000;
// AI-Pilot [AAP-849]: statuses that move the next attempt to the next model
const FALLBACK_STATUSES = new Set([400, 403, 404, 429, 500, 503]);

const str = { type: Type.STRING };
const strList = { type: Type.ARRAY, items: str };

// AI-Pilot [AAP-830]: JSON responseSchema mirroring outputSchema in report-guard.js
const responseSchema = {
  type: Type.OBJECT,
  properties: {
    concerns: strList,
    dietPlan: {
      type: Type.OBJECT,
      properties: {
        label: str,
        meals: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: { name: str, items: strList, nonVeg: { type: Type.BOOLEAN } },
            required: ['name', 'items', 'nonVeg'],
          },
        },
      },
      required: ['label', 'meals'],
    },
    lifestyle: strList,
  },
  required: ['concerns', 'dietPlan', 'lifestyle'],
};

// AI-Pilot [AAP-830]: deterministic AI_FAKE fixture, safe for either diet
const FAKE_OUTPUT = {
  concerns: [
    'Your meal timing may be worth looking at, as late heavy meals can slow digestion.',
    'Drinking a little more water through the day may help keep things regular.',
  ],
  dietPlan: {
    label: 'Gentle 7-day starter plan',
    meals: [
      { name: 'Breakfast', items: ['Vegetable poha with peanuts', 'A glass of buttermilk'], nonVeg: false },
      { name: 'Lunch', items: ['Moong dal', 'Brown rice', 'Cucumber salad'], nonVeg: false },
      { name: 'Dinner', items: ['Two phulkas', 'Lauki sabzi', 'Curd'], nonVeg: false },
    ],
  },
  lifestyle: [
    'Try to finish dinner two to three hours before bed.',
    'Take a ten-minute walk after your largest meal.',
  ],
};

function generationFailed() {
  return Object.assign(new Error('generation_failed'), { code: 'generation_failed' });
}

// AI-Pilot [AAP-830, AAP-849]: refuse fixtures on Cloud Run unless synthetic mode is on
function assertFakeAllowed(config) {
  if (config.AI_FAKE && config.K_SERVICE && !config.SYNTHETIC_MODE) {
    throw Object.assign(new Error('ai_fake_in_prod'), { code: 'ai_fake_in_prod' });
  }
}

// AI-Pilot [AAP-849]: GEMINI_MODELS is a comma-separated list, tried in order
function parseModels(config) {
  return (config.GEMINI_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
}

// AI-Pilot [AAP-849]: real calls need a key and at least one model
function isAiConfigured(config) {
  return config.AI_FAKE || (Boolean(config.GEMINI_API_KEY) && parseModels(config).length > 0);
}

// AI-Pilot [AAP-849]: next model after a busy/blocked/timeout failure, else the same model again
function pickModel(config, prev) {
  const models = parseModels(config);
  if (!prev || !prev.model) return models[0];
  const fallback = prev.reason === 'timeout' || FALLBACK_STATUSES.has(prev.status);
  const next = models[models.indexOf(prev.model) + 1];
  return fallback && next ? next : prev.model;
}

function reasonFor(status) {
  if (status === 403 || status === 404 || status === 400) return 'blocked';
  return 'busy';
}

// AI-Pilot [AAP-849]: SDK retries off; the per-call abort is the only timeout
function makeClient(config, timeoutMs) {
  return new GoogleGenAI({ apiKey: config.GEMINI_API_KEY, httpOptions: { timeout: timeoutMs, retryOptions: { attempts: 1 } } });
}

// AI-Pilot [AAP-849]: one Gemini call; a failure keeps only model, status and reason (report.js logs them), never the SDK message
async function generate(prompt, config, { prev } = {}, deps = {}) {
  if (config.AI_FAKE) return FAKE_OUTPUT;
  const timeoutMs = deps.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const model = pickModel(config, prev);
  const abortSignal = AbortSignal.timeout(timeoutMs);
  let status;
  let reason;
  try {
    const client = deps.client ?? makeClient(config, timeoutMs);
    const result = await client.models.generateContent({
      model,
      contents: prompt,
      config: {
        maxOutputTokens: config.REPORT_MAX_OUTPUT_TOKENS,
        responseMimeType: 'application/json',
        responseSchema,
        // thinking tokens count against maxOutputTokens; low keeps them small (lite models reject thinkingBudget: 0 with 400)
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal,
      },
    });
    const candidate = result.candidates && result.candidates[0];
    if (candidate && candidate.finishReason === 'MAX_TOKENS') reason = 'cut off';
    else if (!result.text) reason = 'blocked';
    else {
      try {
        return JSON.parse(result.text);
      } catch {
        reason = 'bad format';
      }
    }
  } catch (err) {
    status = err && typeof err.status === 'number' ? err.status : undefined;
    // the SDK's own timeout may abort first, so its abort errors count as a timeout too
    const timedOut = abortSignal.aborted || (err && (err.name === 'AbortError' || err.name === 'TimeoutError'));
    reason = timedOut ? 'timeout' : reasonFor(status);
  }
  throw Object.assign(generationFailed(), { model, status, reason });
}

module.exports = { generate, parseModels, isAiConfigured, pickModel, assertFakeAllowed, responseSchema, FAKE_OUTPUT };
