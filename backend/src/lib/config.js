const { z } = require('zod');

// AI-Pilot [AAP-819]: env flags; "false"/"0" parse false (z.coerce.boolean would not)
const flag = z
  .enum(['true', 'false', '1', '0'])
  .default('false')
  .transform((v) => v === 'true' || v === '1');
const positiveInt = (def) => z.coerce.number().int().positive().default(def);

// AI-Pilot [AAP-819]: every variable optional with a safe default
const schema = z.object({
  REAL_USER_TESTING_ENABLED: flag,
  IP_RATE_LIMIT_ENABLED: flag,
  // AI-Pilot [AAP-826]: synthetic mode and the feedback daily cap
  SYNTHETIC_MODE: flag,
  FEEDBACK_DAILY_CAP: positiveInt(500),
  REPORT_DAILY_CAP: positiveInt(100),
  REPORT_SESSION_CAP: positiveInt(5),
  REPORT_IP_PER_MIN: positiveInt(10),
  // AI-Pilot [AAP-825]: daily cap on POST /api/events
  EVENTS_DAILY_CAP: positiveInt(10000),
  CONSENT_RETENTION_MONTHS: positiveInt(12),
  // AI-Pilot [AAP-832]: consent daily cap and public privacy contact address
  CONSENT_DAILY_CAP: positiveInt(500),
  PRIVACY_CONTACT_EMAIL: z.string().optional(),
  MONGODB_URI: z.string().optional(),
  REDIS_URL: z.string().optional(),
  GCP_PROJECT: z.string().optional(),
  FIRESTORE_EMULATOR_HOST: z.string().optional(),
  // AI-Pilot [AAP-830, AAP-849]: Gemini report generation; GEMINI_API_KEY is a secret, never logged or returned; K_SERVICE is set by Cloud Run
  AI_FAKE: flag,
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODELS: z.string().optional(),
  // AI-Pilot [AAP-853]: room for a 7-day, 28-meal plan plus thinking tokens
  REPORT_MAX_OUTPUT_TOKENS: positiveInt(8192),
  K_SERVICE: z.string().optional(),
});

// AI-Pilot [AAP-819]: parse env; empty strings count as unset
function loadConfig(env = process.env) {
  const input = {};
  for (const key of Object.keys(schema.shape)) {
    if (env[key] !== undefined && env[key] !== '') input[key] = env[key];
  }
  return schema.parse(input);
}

module.exports = { loadConfig };
