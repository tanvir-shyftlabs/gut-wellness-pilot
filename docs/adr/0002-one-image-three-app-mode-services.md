# ADR 0002: One image, three APP_MODE services

Source: architecture package `arch-20261229102456-a5e679` as described in the [README](../../README.md) intro and [docs/DEPLOY.md](../DEPLOY.md); recorded by AAP-821.

Status: Accepted

## Context

The pilot needs three surfaces with different audiences: the public participant app (with its Report and Pilot data APIs), the study dashboard and the admin withdrawal API. The dashboard and the admin API must sit behind Identity-Aware Proxy (IAP). They share content, scoring and data access code.

## Decision

Build one container image from the root `Dockerfile` and deploy it as three Cloud Run services. The `APP_MODE` variable selects which service an instance is: participant, study dashboard or admin withdrawal API.

## Consequences

- One build, one test run and one image to scan and roll back.
- A mode-gating bug exposes the wrong routes on the wrong service. Each mode must expose only its own routes, and the public service must never serve dashboard or admin routes.
- IAP protects the dashboard and admin services at the edge. The app still verifies the IAP token (`IAP_AUDIENCE`).
- Built today: `APP_MODE` is declared in `.env.example` and DEPLOY.md. Planned: the backend does not read it yet, so route gating per mode does not exist.
- Only the participant service is deployed. The "Gaps" section of DEPLOY.md lists `wellness-study` and `wellness-admin` as not yet deployed.

## When to revisit

- One service needs dependencies the others must not ship (for example, admin-only libraries).
- The services need different release cadences or separate rollbacks.
