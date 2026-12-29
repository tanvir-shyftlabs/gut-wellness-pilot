# ADR 0001: Firestore instead of the provisioned MongoDB and Redis

Source: CEO decision "GCP-native" for the data store; recorded by AAP-821.

Status: Accepted

## Context

The deploy provisions two private databases and sets `MONGODB_URI` and `REDIS_URL` on the running Cloud Run service. The architecture approved for this pilot is GCP-native: Cloud Run, Vertex AI and Firestore. Using the provisioned databases would mean a second data platform outside GCP.

## Decision

Use Firestore for every stored record (consent receipts, feedback and counters, see [docs/DEPLOY.md](../DEPLOY.md#backup)). Leave `MONGODB_URI` and `REDIS_URL` unused. The app must not read them, and `.env.example` lists them only as commented-out, unused names.

## Consequences

- No local MongoDB or Redis. The Firestore emulator on `localhost:8085` stands in for local runs and tests (AAP-816, `docker-compose.yml`).
- `firestore.rules` is part of the data surface and is reviewed like code. It is empty today; writing it is planned.
- Firestore itself is not yet listed as provisioned in `infra/INFRA.md` (see the "Gaps" section of [docs/DEPLOY.md](../DEPLOY.md)).
- The two provisioned databases still exist and cost money until DevOps removes them.
- Counters and caps (see [ADR 0004](0004-rate-limit-slots-reserved-before-model-call.md)) use Firestore transactions, not Redis.

## When to revisit

- The CEO drops the GCP-native decision, or the deploy moves off GCP.
- Firestore cost or transaction limits block the counters that caps and rate limits need.
