# ADR 0004: Rate-limit slots reserved before the model call

Source: Wave 1 deploy settings and pre-launch checklist in [docs/DEPLOY.md](../DEPLOY.md) ("caps and rate-limit events are logged without personal data"); recorded by AAP-821.

Status: Accepted (limiter planned, not built)

## Context

Each report calls Vertex AI, which costs money. DEPLOY.md defines caps: `REPORT_DAILY_CAP`, `REPORT_SESSION_CAP`, `REPORT_IP_PER_MIN` (when `IP_RATE_LIMIT_ENABLED` is on) and `REPORT_MAX_OUTPUT_TOKENS`. If the app checks the count, calls the model and only then increments, concurrent requests can all pass the check and overshoot the cap and the budget.

## Decision

Reserve the slot first: increment the counter in one atomic Firestore transaction and reject the request if the cap is reached. Only a request holding a slot calls the model. A failed model call keeps its slot consumed and is not refunded, because a refund path reopens the race and a failed call may still have cost tokens.

## Consequences

- Caps are never overshot, even under parallel requests or several Cloud Run instances.
- A model outage can use up the daily cap early. Operators raise the cap through `APP_ENV` if needed.
- Cap and rate-limit rejections are logged without personal data. The IP is hashed with `IP_HASH_SECRET`.
- Built today: only the variable names exist. Planned: the counters, the transaction and the rejection logging.

## When to revisit

- The limiter moves off Firestore (for example, to Redis or Cloud Armor), which changes how atomic reservation works.
- Model failures become frequent enough that consumed slots block real participants.
