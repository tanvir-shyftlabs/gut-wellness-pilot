# gut-wellness-pilot

Single Next.js codebase built into one container image and deployed as three Cloud Run services: the public participant app with its Report and Pilot data APIs, the IAP-protected study dashboard, and the IAP-protected admin withdrawal API. Also holds the operator withdrawal script, the withdrawal runbook, and the versioned question, scoring, safety, reference and validation-scenario content.

_Scaffolded by the DevOps Bot from architecture package `arch-20261229102456-a5e679`. This is a starting structure only — real implementation happens through the normal ticket pipeline._

## Layout contract

This repo is a single-host web app: `backend/` + `frontend/` with one root `Dockerfile` serving both from one process on one port — frontend at `/` (SPA fallback), API under `/api`.

The Dockerfile assumes these entrypoints — keep them stable or update the Dockerfile in the same change:

| Backend | Entrypoint the Dockerfile runs |
|---------|-------------------------------|
| node    | `backend/src/index.js` (`node src/index.js`) |
| python  | `backend/main.py` exposing `app` (`uvicorn main:app`) |
| go      | root go module, `go build ./...` output |
| java    | jar with a `Main-Class` manifest (`build/libs/*.jar` or `target/*.jar`) |
| ruby    | `backend/config.ru` (`bundle exec puma`) |
| dotnet  | first `*.dll` in publish output |

Built frontend assets land in `./public` (`wwwroot/` for .NET) — the backend must serve them statically with an SPA fallback. Backends read the port from `$PORT` where the CMD does not pass it explicitly.

## Run

Prerequisites: Docker and Node 22. `npm run dev` uses POSIX inline environment variables, so it runs on Linux and macOS only, not Windows.

1. Install dependencies and start everything:

```sh
npm ci && npm run dev
```

2. Open http://localhost:8080/ for the app. The Firestore emulator listens on `localhost:8085`.
3. In another terminal, seed the emulator with synthetic data (`config/app` with `reportsEnabled: true`):

```sh
npm run seed
```

4. Stop the emulator when done:

```sh
npm run emulator:down
```

`npm run dev` builds the static frontend into `backend/public` and serves it from the backend, the same way the production image does (see the [Layout contract](#layout-contract)). Variable names are listed in [`.env.example`](.env.example).

## Test

```sh
docker compose up -d --wait firestore && npm test
```

For the browser check against the local server (needs `playwright`):

```sh
node .atlas/live-check.mjs http://localhost:8080 --plain-http
```

## How the app is served

After every deploy the `live-check` job of the deploy workflow opens the live site in a browser with `.atlas/live-check.mjs` and fails on a broken page: an uncaught error, a script or API call that fails, an empty page, or an HTTPS-only browser feature used on a plain-HTTP site.

Run the same check yourself with `node .atlas/live-check.mjs <url>` (needs `playwright`). Add `--plain-http` to open a local server the way a plain-HTTP deploy is opened; `localhost` alone hides those failures.

## Deployment (Google Cloud)

`.github/workflows/deploy.yml` runs `.atlas/deploy.sh` on every merge to `main`: it builds the root `Dockerfile`, pushes the image and rolls it out, then checks the app answers.

The DevOps Bot stores the cloud key as the secret `GCP_CREDENTIALS` in the `gcp-deploy` environment (only `main` may use it where the GitHub plan allows) and sets the repo variables. Until they exist the job is skipped. The infrastructure itself is in `infra/`. See [docs/DEPLOY.md](docs/DEPLOY.md) for settings, redeploy, rollback and pre-launch checks.

**Treat any change under `.github/workflows/` or `.atlas/` as a credential change**: a workflow step on `main` can use the cloud key.
