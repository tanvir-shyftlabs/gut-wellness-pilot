const { VertexAI, SchemaType } = require('@google-cloud/vertexai');

const REQUEST_TIMEOUT_MS = 30000;

const str = { type: SchemaType.STRING };
const strList = { type: SchemaType.ARRAY, items: str };

// AI-Pilot [AAP-830]: JSON responseSchema mirroring outputSchema in report-guard.js
const responseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    concerns: strList,
    dietPlan: {
      type: SchemaType.OBJECT,
      properties: {
        label: str,
        meals: {
          type: SchemaType.ARRAY,
          items: {
            type: SchemaType.OBJECT,
            properties: { name: str, items: strList, nonVeg: { type: SchemaType.BOOLEAN } },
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

// AI-Pilot [AAP-830]: deterministic VERTEX_FAKE fixture, safe for either diet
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

// AI-Pilot [AAP-830]: refuse fixtures on Cloud Run unless synthetic mode is on
function assertFakeAllowed(config) {
  if (config.VERTEX_FAKE && config.K_SERVICE && !config.SYNTHETIC_MODE) {
    throw Object.assign(new Error('vertex_fake_in_prod'), { code: 'vertex_fake_in_prod' });
  }
}

// AI-Pilot [AAP-830]: one Vertex AI call via ADC; SDK errors become a bare generation_failed
async function generate(prompt, config) {
  if (config.VERTEX_FAKE) return structuredClone(FAKE_OUTPUT);
  try {
    const model = new VertexAI({ project: config.GCP_PROJECT, location: config.VERTEX_LOCATION }).getGenerativeModel(
      {
        model: config.VERTEX_MODEL,
        generationConfig: { maxOutputTokens: config.REPORT_MAX_OUTPUT_TOKENS, responseMimeType: 'application/json', responseSchema },
      },
      { timeout: REQUEST_TIMEOUT_MS },
    );
    const result = await model.generateContent({ contents: [{ role: 'user', parts: [{ text: prompt }] }] });
    return JSON.parse(result.response.candidates[0].content.parts[0].text);
  } catch {
    // SDK messages can echo the prompt, so nothing from the original error is kept
    throw generationFailed();
  }
}

module.exports = { generate, assertFakeAllowed, responseSchema, FAKE_OUTPUT };
