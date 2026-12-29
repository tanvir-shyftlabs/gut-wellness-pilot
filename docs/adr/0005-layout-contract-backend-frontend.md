# ADR 0005: Layout contract instead of Next.js route handlers

Source: DevOps Bot layout contract in the [README](../../README.md#layout-contract) and the root `Dockerfile` entrypoints; recorded by AAP-821.

Status: Accepted

## Context

The scaffold contains both a Next.js shape (an empty `app/api/`, a root `middleware.ts`) and the platform's `backend/` + `frontend/` layout. A developer used to Next.js would put API code in `app/api` route handlers. The platform deploys one image that serves everything from one process on one port.

## Decision

Keep the layout contract. `backend/src/index.js` is the server: it serves the API under `/api` and the built frontend from `./public` with a fallback to `index.html`. The frontend is a static Next.js export (`output: 'export'` in `frontend/next.config.js`), copied to `backend/public` by `npm run build:app`. Do not add Next.js route handlers.

## Consequences

- The `Dockerfile`, the README and `backend/src/index.js` change together.
- Static export means no Next.js server features: no route handlers, no server middleware and no per-request rendering.
- The empty `app/api/` and the placeholder root `middleware.ts` are scaffold leftovers, not the API surface.
- Security headers, including the Content Security Policy, are set by the backend (see [ADR 0006](0006-csp-script-policy-nextjs-inline-scripts.md)).

## When to revisit

- The platform stops using the layout contract.
- A feature needs Next.js server rendering that a static export cannot provide.
