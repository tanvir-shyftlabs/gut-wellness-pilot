# ADR 0003: Session in browser memory, no health data stored

Source: approved prototype `proto-20261229092758-d97f1d` (see [AGENTS.md](../../AGENTS.md), "held in memory for the session only"), the consent notice in `content/` (AAP-820) and the [privacy and withdrawal runbook](../privacy-withdrawal.md); recorded by AAP-821.

Status: Accepted

## Context

Participants answer questions about meals, sleep, stress and digestion, which is health-related data. Storing it on the server would add retention, breach and withdrawal duties that a short pilot does not need.

## Decision

The participant's session (profile, answers, diet preference and the generated report) lives only in browser memory. The server stores no answers or reports. Firestore holds only consent receipts, feedback and counters ([docs/DEPLOY.md](../DEPLOY.md#backup)). Withdrawal therefore deletes the consent receipt and feedback, following the [privacy and withdrawal runbook](../privacy-withdrawal.md).

## Consequences

- A reload or a closed tab loses the session. The participant starts again.
- No server-side recovery, resume or analytics of answers is possible.
- The report is sent to the model per request and is not saved. Vertex AI prompt retention must be checked (DEPLOY.md pre-launch checklist).
- The draft consent notice in `content/consent-notice.ts` says "We store your answers without your name". That text must match this decision before it leaves draft.
- The withdrawal runbook is still a placeholder (planned).

## When to revisit

- The study protocol requires answers to persist across visits or for later analysis.
- Ethics or legal review requires a stored copy of what each participant saw.
