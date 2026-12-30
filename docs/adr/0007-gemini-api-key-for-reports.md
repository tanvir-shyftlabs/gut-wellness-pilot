# ADR 0007: Gemini API key replaces Vertex AI for reports

Source: AAP-849. Supersedes the "Vertex AI" model choice named in [ADR 0001](0001-firestore-instead-of-mongodb-redis.md), [ADR 0003](0003-session-in-browser-memory-no-health-data.md) and [ADR 0004](0004-rate-limit-slots-reserved-before-model-call.md); those stay as history.

Status: Accepted

## Context

Vertex AI refuses every report call with HTTP 403 ("Access requires an eligible paid billing account") because the Google Cloud project is on a free trial. The backend also used the outdated `@google-cloud/vertexai` package. The team needs real AI reports to test the flow with made-up data.

On the free tier (30 Dec 2026), `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite` answered in about 1 second. Larger models returned 503 (high demand) or gave no answer within 40 seconds.

## Decision

- Reports use the Gemini API with an API key, through `@google/genai`, in `backend/src/lib/gemini.js`.
- `GEMINI_API_KEY` is a secret (Secret Manager, never `APP_ENV`, never logged or sent to the browser). `GEMINI_MODELS` lists models in order and has no default. `AI_FAKE=true` returns the sample report with no outside call.
- Each call waits at most 45 seconds and is then aborted. The SDK's own retries are off.
- A report makes at most 2 calls. After a 400, 403, 404, 429, 500, 503 or timeout, the second call uses the next model in `GEMINI_MODELS`; otherwise (bad format, diet mismatch, cut off, or no next model) it retries the same model.
- Thinking is set to `thinkingLevel: LOW` (at most about 124 thinking tokens in tests) so thinking cannot use up `REPORT_MAX_OUTPUT_TOKENS`. The lite models reject `thinkingBudget: 0` with HTTP 400.
- Without a key or a model (and without `AI_FAKE`), `/api/report` answers `503 not_configured` before any slot or counter is used. The app still starts and `/health` stays 200.
- Failure logs carry only the model name, the HTTP status and a short reason.

## Consequences

- Google may keep and use free-tier content to improve its products. Real health answers must not be sent, so `/api/report` answers `503 ai_blocked_real_users` whenever `REAL_USER_TESTING_ENABLED=true` and `AI_FAKE` is not true. The consent tooltip tells participants to enter made-up details only; legal must review that wording before real users join.
- Lifting the real-user block needs a separate, approved ticket (for example a paid tier with no data use, and a new retention review).
- Worst-case AI wait per report is about 90 seconds (2 × 45 s).
- The slot is still reserved before the model call (ADR 0004), so failed calls keep their slot.
