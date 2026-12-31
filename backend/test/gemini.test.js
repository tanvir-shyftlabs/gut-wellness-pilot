// AI-Pilot [AAP-849]: Gemini client: model fallback, timeout abort, no SDK retries, low thinking level, fake mode
const test = require('node:test');
const assert = require('node:assert');
const { generate, parseModels, isAiConfigured, pickModel, assertFakeAllowed, FAKE_OUTPUT, responseSchema } = require('../src/lib/gemini');

const config = { GEMINI_API_KEY: 'AIzaSy-SENTINEL', GEMINI_MODELS: 'model-a, model-b', REPORT_MAX_OUTPUT_TOKENS: 2048 };
const good = { text: JSON.stringify(FAKE_OUTPUT), candidates: [{ finishReason: 'STOP' }] };

// stub client: each call runs the next behaviour and records the request
function stub(...behaviours) {
  const requests = [];
  const client = {
    models: {
      generateContent: async (req) => {
        requests.push(req);
        return behaviours[requests.length - 1](req);
      },
    },
  };
  return { client, requests };
}
// never settles until aborted; the ref'd timer keeps the loop alive, since AbortSignal.timeout's is unref'd
const hangUntil = (signal, error = new Error('aborted')) =>
  new Promise((_, reject) => {
    const keepAlive = setTimeout(() => {}, 5000);
    signal.addEventListener('abort', () => {
      clearTimeout(keepAlive);
      reject(error);
    });
  });
const fail = (status) => () => {
  throw Object.assign(new Error(`echo ${config.GEMINI_API_KEY}`), { status });
};

// two attempts as report.js runs them: the first failure becomes prev
async function twoAttempts(cfg, s, timeoutMs) {
  let prev;
  try {
    return await generate('prompt', cfg, { attempt: 0 }, { client: s.client, timeoutMs });
  } catch (err) {
    prev = { model: err.model, status: err.status, reason: err.reason };
  }
  return generate('prompt', cfg, { attempt: 1, prev }, { client: s.client, timeoutMs });
}

for (const status of [400, 403, 404, 429, 500, 503]) {
  test(`${status} on model A: attempt 2 uses model B`, async () => {
    const s = stub(fail(status), () => good);
    assert.deepStrictEqual(await twoAttempts(config, s), FAKE_OUTPUT);
    assert.deepStrictEqual(s.requests.map((r) => r.model), ['model-a', 'model-b']);
  });
}

test('a hang past the timeout aborts the call and attempt 2 uses model B', async () => {
  const s = stub((req) => hangUntil(req.config.abortSignal), () => good);
  assert.deepStrictEqual(await twoAttempts(config, s, 20), FAKE_OUTPUT);
  assert.strictEqual(s.requests[0].config.abortSignal.aborted, true);
  assert.deepStrictEqual(s.requests.map((r) => r.model), ['model-a', 'model-b']);
});

test('timeout failure carries reason timeout and no message from the SDK', async () => {
  const s = stub((req) => hangUntil(req.config.abortSignal, new Error(`echo ${config.GEMINI_API_KEY}`)));
  await assert.rejects(generate('prompt', config, {}, { client: s.client, timeoutMs: 10 }), (err) => {
    assert.strictEqual(err.code, 'generation_failed');
    assert.strictEqual(err.message, 'generation_failed');
    assert.strictEqual(err.reason, 'timeout');
    assert.strictEqual(err.model, 'model-a');
    return true;
  });
});

test('one model only: a 503 retries the same model', async () => {
  const s = stub(fail(503), () => good);
  await twoAttempts({ ...config, GEMINI_MODELS: 'model-a' }, s);
  assert.deepStrictEqual(s.requests.map((r) => r.model), ['model-a', 'model-a']);
});

test('bad format answer retries the same model', async () => {
  const s = stub(() => ({ text: '{not json', candidates: [{ finishReason: 'STOP' }] }), () => good);
  assert.deepStrictEqual(await twoAttempts(config, s), FAKE_OUTPUT);
  assert.deepStrictEqual(s.requests.map((r) => r.model), ['model-a', 'model-a']);
});

test('MAX_TOKENS is treated as cut off', async () => {
  const s = stub(() => ({ text: '{"concerns":[', candidates: [{ finishReason: 'MAX_TOKENS' }] }));
  await assert.rejects(generate('prompt', config, {}, { client: s.client }), { code: 'generation_failed', reason: 'cut off', model: 'model-a' });
});

test('statuses map to short reasons', async () => {
  for (const [status, reason] of [[403, 'blocked'], [404, 'blocked'], [429, 'busy'], [503, 'busy']]) {
    await assert.rejects(generate('prompt', config, {}, { client: stub(fail(status)).client }), { status, reason });
  }
});

test('request: thinking level low, JSON schema, max tokens and an abort signal', async () => {
  const s = stub(() => good);
  await generate('the prompt', config, {}, { client: s.client });
  const req = s.requests[0];
  assert.strictEqual(req.contents, 'the prompt');
  assert.deepStrictEqual(req.config.thinkingConfig, { thinkingLevel: 'LOW' });
  assert.ok(!('thinkingBudget' in req.config.thinkingConfig));
  assert.strictEqual(req.config.maxOutputTokens, 2048);
  assert.strictEqual(req.config.responseMimeType, 'application/json');
  assert.ok(req.config.responseSchema);
  assert.ok(req.config.abortSignal instanceof AbortSignal);
});

test('real SDK client: one fetch per generate (retries off), status kept, key not in the error', async (t) => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return new Response(JSON.stringify({ error: { code: 503, message: 'high demand', status: 'UNAVAILABLE' } }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  t.after(() => (globalThis.fetch = realFetch));
  await assert.rejects(generate('prompt', config), (err) => {
    assert.deepStrictEqual({ model: err.model, status: err.status, reason: err.reason }, { model: 'model-a', status: 503, reason: 'busy' });
    assert.ok(!JSON.stringify(err).includes(config.GEMINI_API_KEY));
    assert.ok(!err.message.includes(config.GEMINI_API_KEY));
    return true;
  });
  assert.strictEqual(calls.length, 1);
  assert.match(calls[0], /model-a:generateContent/);
});

test('real SDK client: a hung fetch is aborted at the timeout', async (t) => {
  let aborted = false;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, init) => {
    init.signal.addEventListener('abort', () => (aborted = true));
    return hangUntil(init.signal, init.signal.reason);
  };
  t.after(() => (globalThis.fetch = realFetch));
  await assert.rejects(generate('prompt', config, {}, { timeoutMs: 30 }), { reason: 'timeout', model: 'model-a' });
  assert.strictEqual(aborted, true);
});

test('AI_FAKE returns the sample and makes no client call', async () => {
  const s = stub(() => good);
  assert.strictEqual(await generate('prompt', { AI_FAKE: true }, {}, { client: s.client }), FAKE_OUTPUT);
  assert.strictEqual(s.requests.length, 0);
});

test('parseModels splits, trims and drops empties', () => {
  assert.deepStrictEqual(parseModels({ GEMINI_MODELS: ' a , ,b,' }), ['a', 'b']);
  assert.deepStrictEqual(parseModels({}), []);
});

test('isAiConfigured needs AI_FAKE, or a key and a model', () => {
  assert.strictEqual(isAiConfigured({ AI_FAKE: true }), true);
  assert.strictEqual(isAiConfigured(config), true);
  assert.strictEqual(isAiConfigured({ GEMINI_MODELS: 'a' }), false);
  assert.strictEqual(isAiConfigured({ GEMINI_API_KEY: 'k' }), false);
  assert.strictEqual(isAiConfigured({ GEMINI_API_KEY: 'k', GEMINI_MODELS: ' , ' }), false);
});

test('pickModel: first model, next on fallback, same otherwise', () => {
  assert.strictEqual(pickModel(config), 'model-a');
  assert.strictEqual(pickModel(config, { model: 'model-a', reason: 'timeout' }), 'model-b');
  assert.strictEqual(pickModel(config, { model: 'model-a', status: 429, reason: 'busy' }), 'model-b');
  assert.strictEqual(pickModel(config, { model: 'model-a', reason: 'diet mismatch' }), 'model-a');
  assert.strictEqual(pickModel(config, { model: 'model-a', status: 400, reason: 'blocked' }), 'model-b');
  assert.strictEqual(pickModel(config, { model: 'model-b', status: 503, reason: 'busy' }), 'model-b');
});

test('assertFakeAllowed throws on Cloud Run without SYNTHETIC_MODE', () => {
  assert.throws(() => assertFakeAllowed({ AI_FAKE: true, K_SERVICE: 'svc' }), { code: 'ai_fake_in_prod' });
  assert.doesNotThrow(() => assertFakeAllowed({ AI_FAKE: true, K_SERVICE: 'svc', SYNTHETIC_MODE: true }));
  assert.doesNotThrow(() => assertFakeAllowed({ AI_FAKE: true }));
});

// AI-Pilot [AAP-853]: responseSchema asks for days of meals, not a flat meals list
test('responseSchema dietPlan is days of meals', () => {
  const plan = responseSchema.properties.dietPlan;
  assert.deepStrictEqual(plan.required, ['label', 'days']);
  assert.ok(!('meals' in plan.properties));
  const day = plan.properties.days.items;
  assert.deepStrictEqual(day.required, ['day', 'meals']);
  assert.strictEqual(day.properties.day.type, 'INTEGER');
  assert.deepStrictEqual(day.properties.meals.items.required, ['name', 'items', 'nonVeg']);
  assert.deepStrictEqual(day.properties.meals.items.properties.name.enum, ['Breakfast', 'Lunch', 'Evening snack', 'Dinner']);
});
