# ADR 0006: Content Security Policy for Next.js inline scripts

Source: AAP-821 and the Next.js Content Security Policy guidance; constrained by [ADR 0005](0005-layout-contract-backend-frontend.md).

Status: Accepted (policy planned, not built)

## Context

A Content Security Policy (CSP) limits which scripts the browser runs and is the main defense against injected scripts. Next.js emits inline `<script>` tags for hydration, so a strict `script-src 'self'` breaks the app. The usual Next.js fix is a per-request nonce set in middleware. This app is a static export served by `backend/src/index.js`, so there is no per-request rendering and the HTML cannot carry a fresh nonce.

## Decision

The backend sends the CSP header for HTML responses. `script-src` allows `'self'` plus the inline scripts Next.js emits, identified by SHA-256 hashes computed from the exported HTML at build time. `'unsafe-inline'` is used only if hashing proves unworkable, and that fallback must be recorded here.

## Consequences

- Built today: nothing. No CSP header is set, and the root `middleware.ts` is an empty placeholder that would not run in a static export anyway.
- Planned: hash generation in `npm run build:app` and the header in `backend/src/index.js`.
- Hashes change on every build, so the header must come from the same build as the HTML.
- Hashes are weaker than nonces only if an attacker can inject one of the exact allowed scripts. The `'unsafe-inline'` fallback would allow any inline script.
- `script-src` also allows `'wasm-unsafe-eval'` (AAP-844): the client-side PDF builder (`@react-pdf/renderer`) compiles WebAssembly, which CSP blocks otherwise. It permits WebAssembly compilation only, not JavaScript `eval`; `'unsafe-eval'` stays forbidden. The builder fetches its WebAssembly from a `data:` URL, so `connect-src` is `'self' data:`. A `data:` URL carries its content inline and reaches no server, so this opens no new network destination; `data:` stays off `script-src`.
- `live-check` fails on blocked scripts, so a wrong policy shows up after deploy.

## When to revisit

- The app moves to Next.js server rendering, where nonce support can be wired in.
- A Next.js upgrade changes how inline scripts are emitted.
