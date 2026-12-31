const { GoogleGenAI, Type, ThinkingLevel } = require('@google/genai');
const { MEAL_NAMES } = require('./report-guard');

// AI-Pilot [AAP-849, AAP-853]: per-call limit for a full week; 2 calls (120 s) stay under Cloud Run's 300 s default
const REQUEST_TIMEOUT_MS = 60000;
// AI-Pilot [AAP-849]: statuses that move the next attempt to the next model
const FALLBACK_STATUSES = new Set([400, 403, 404, 429, 500, 503]);

const str = { type: Type.STRING };
const strList = { type: Type.ARRAY, items: str };

// AI-Pilot [AAP-830, AAP-853]: JSON responseSchema mirroring outputSchema in report-guard.js; dietPlan is days of meals
const responseSchema = {
  type: Type.OBJECT,
  properties: {
    concerns: strList,
    dietPlan: {
      type: Type.OBJECT,
      properties: {
        label: str,
        days: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              day: { type: Type.INTEGER },
              meals: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  // AI-Pilot [AAP-853]: meal name limited to the four fixed meals
                  properties: { name: { type: Type.STRING, format: 'enum', enum: MEAL_NAMES }, items: strList, nonVeg: { type: Type.BOOLEAN } },
                  required: ['name', 'items', 'nonVeg'],
                },
              },
            },
            required: ['day', 'meals'],
          },
        },
      },
      required: ['label', 'days'],
    },
    lifestyle: strList,
  },
  required: ['concerns', 'dietPlan', 'lifestyle'],
};

// AI-Pilot [AAP-830, AAP-853]: deterministic AI_FAKE fixture, a varied vegetarian week safe for either diet
const FAKE_OUTPUT = {
  concerns: [
    'Your meal timing may be worth looking at, as late heavy meals can slow digestion.',
    'Drinking a little more water through the day may help keep things regular.',
  ],
  dietPlan: {
    label: 'Gentle 7-day plan',
    days: [
      {
        day: 1,
        meals: [
          { name: 'Breakfast', items: ['Vegetable poha with peanuts', 'Buttermilk'], nonVeg: false },
          { name: 'Lunch', items: ['Moong dal', 'Brown rice', 'Cucumber salad'], nonVeg: false },
          { name: 'Evening snack', items: ['Roasted chana', 'Lemon water'], nonVeg: false },
          { name: 'Dinner', items: ['Two phulkas', 'Lauki sabzi', 'Curd'], nonVeg: false },
        ],
      },
      {
        day: 2,
        meals: [
          { name: 'Breakfast', items: ['Vegetable upma', 'Coconut chutney'], nonVeg: false },
          { name: 'Lunch', items: ['Rajma', 'Steamed rice', 'Carrot salad'], nonVeg: false },
          { name: 'Evening snack', items: ['Fruit bowl with papaya'], nonVeg: false },
          { name: 'Dinner', items: ['Vegetable khichdi', 'Curd'], nonVeg: false },
        ],
      },
      {
        day: 3,
        meals: [
          { name: 'Breakfast', items: ['Two idlis', 'Sambar'], nonVeg: false },
          { name: 'Lunch', items: ['Palak dal', 'Two phulkas', 'Beetroot raita'], nonVeg: false },
          { name: 'Evening snack', items: ['Sprouts chaat'], nonVeg: false },
          { name: 'Dinner', items: ['Bajra roti', 'Mixed vegetable sabzi', 'Buttermilk'], nonVeg: false },
        ],
      },
      {
        day: 4,
        meals: [
          { name: 'Breakfast', items: ['Besan chilla', 'Mint chutney'], nonVeg: false },
          { name: 'Lunch', items: ['Chole', 'Jeera rice', 'Onion salad'], nonVeg: false },
          { name: 'Evening snack', items: ['A handful of almonds', 'Green tea'], nonVeg: false },
          { name: 'Dinner', items: ['Two phulkas', 'Tinda sabzi', 'Moong dal'], nonVeg: false },
        ],
      },
      {
        day: 5,
        meals: [
          { name: 'Breakfast', items: ['Dalia with milk', 'A banana'], nonVeg: false },
          { name: 'Lunch', items: ['Sambar rice', 'Beans poriyal', 'Curd'], nonVeg: false },
          { name: 'Evening snack', items: ['Makhana roasted in ghee'], nonVeg: false },
          { name: 'Dinner', items: ['Paneer bhurji', 'Two phulkas', 'Cucumber raita'], nonVeg: false },
        ],
      },
      {
        day: 6,
        meals: [
          { name: 'Breakfast', items: ['Moong dal dosa', 'Tomato chutney'], nonVeg: false },
          { name: 'Lunch', items: ['Kadhi', 'Steamed rice', 'Bhindi sabzi'], nonVeg: false },
          { name: 'Evening snack', items: ['Guava slices', 'Buttermilk'], nonVeg: false },
          { name: 'Dinner', items: ['Vegetable dalia', 'Curd'], nonVeg: false },
        ],
      },
      {
        day: 7,
        meals: [
          { name: 'Breakfast', items: ['Ragi porridge', 'A few walnuts'], nonVeg: false },
          { name: 'Lunch', items: ['Masoor dal', 'Two jowar rotis', 'Cabbage sabzi'], nonVeg: false },
          { name: 'Evening snack', items: ['Corn and cucumber chaat'], nonVeg: false },
          { name: 'Dinner', items: ['Lemon rice', 'Lauki raita', 'Toasted papad'], nonVeg: false },
        ],
      },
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
