# Deploying gut-wellness-pilot

The app is live at `https://arch-2026122910245-7a6ef-mdkfn2i2tq-uc.a.run.app` on Google Cloud Run, listening on `$PORT=8080`. Infrastructure is described in [infra/INFRA.md](../infra/INFRA.md). Real-user testing stays blocked until the gaps at the end of this page close.

## What exists

- `.github/workflows/deploy.yml` runs on push to `main` and on `workflow_dispatch`.
- The `deploy` job runs `.atlas/deploy.sh`. It builds the root `Dockerfile` and pushes the image to Artifact Registry `projects/smooth-ace-479910-g0/locations/us-central1/repositories/arch-2026122910245-7a6ef`. It then runs `gcloud run services update arch-2026122910245-7a6ef` and polls `APP_URL` until it answers 2xx to 4xx.
- The `live-check` job runs `.atlas/live-check.mjs` in a browser and fails on a broken page.
- Infrastructure lives in `infra/` (see `infra/INFRA.md`).

## Settings

The `deploy` job is skipped unless all five repo variables are set.

| Name | Kind | Purpose |
|---|---|---|
| `GCP_PROJECT_ID` | Repo variable | Google Cloud project |
| `GCP_REGION` | Repo variable | Cloud Run region |
| `GCP_IMAGE_REPOSITORY` | Repo variable | Artifact Registry repository |
| `GCP_SERVICE` | Repo variable | Cloud Run service name |
| `APP_URL` | Repo variable | URL polled after deploy and opened by `live-check` |
| `GCP_CREDENTIALS` | Secret, `gcp-deploy` environment | Cloud key used to deploy |
| `APP_ENV` | Secret, `gcp-deploy` environment | JSON object of env var values for the service |

Terraform variables in `infra/` for monitoring, set in the tfvars file and never in code: `alert_email` (notification email), `billing_account` (billing account id) and `create_budget` (default `true`).

`APP_ENV` is applied with `--update-env-vars`. A name with the value `null` is removed with `--remove-env-vars`. Values are never written in this repo.

## Environment variables

Names match `.env.example`.

| Name | Purpose | Secret? | Where set |
|---|---|---|---|
| `APP_MODE` | App mode flag | No | `.env` locally, `APP_ENV` deployed |
| `GCP_PROJECT` | GCP project id | No | `.env` locally, `APP_ENV` deployed |
| `FIRESTORE_EMULATOR_HOST` | Firestore emulator host:port | No | Local only, never set on the service |
| `VERTEX_LOCATION` | Vertex AI region | No | `.env` locally, `APP_ENV` deployed |
| `VERTEX_MODEL` | Vertex AI model name | No | `.env` locally, `APP_ENV` deployed |
| `VERTEX_FAKE` | Use the fake Vertex client | No | `.env` locally, `APP_ENV` deployed |
| `REAL_USER_TESTING_ENABLED` | Allow real participants | No | `.env` locally, `APP_ENV` deployed |
| `SYNTHETIC_MODE` | Synthetic data only | No | `.env` locally, `APP_ENV` deployed |
| `REPORT_DAILY_CAP` | Daily cap on reports | No | `.env` locally, `APP_ENV` deployed |
| `REPORT_SESSION_CAP` | Per-session cap on reports | No | `.env` locally, `APP_ENV` deployed |
| `IP_RATE_LIMIT_ENABLED` | Per-IP rate limiting | No | `.env` locally, `APP_ENV` deployed |
| `REPORT_IP_PER_MIN` | Report requests per IP per minute | No | `.env` locally, `APP_ENV` deployed |
| `REPORT_MAX_OUTPUT_TOKENS` | Max output tokens per report | No | `.env` locally, `APP_ENV` deployed |
| `CONSENT_DAILY_CAP` | Daily cap on consent writes | No | `.env` locally, `APP_ENV` deployed |
| `FEEDBACK_DAILY_CAP` | Daily cap on feedback writes | No | `.env` locally, `APP_ENV` deployed |
| `EVENTS_DAILY_CAP` | Daily cap on event writes (default 10000) | No | `.env` locally, `APP_ENV` deployed |
| `IP_HASH_SECRET` | Secret used to hash IPs | Yes | Secret Manager (see below) |
| `CONSENT_RETENTION_MONTHS` | Months to keep consent records | No | `.env` locally, `APP_ENV` deployed |
| `PRIVACY_CONTACT_EMAIL` | Contact for privacy requests | No | `.env` locally, `APP_ENV` deployed |
| `IAP_AUDIENCE` | Expected IAP token audience | No | `.env` locally, `APP_ENV` deployed |
| `IAP_CLIENT_ID` | IAP OAuth client id | Yes | Deploy secret store, never committed |
| `WITHDRAW_API_URL` | URL of the admin withdrawal API | No | `.env` locally, `APP_ENV` deployed |
| `MONGODB_URI` | Set on the service by the provision, unused (Firestore replaces it) | No | Provision |
| `REDIS_URL` | Set on the service by the provision, unused (Firestore replaces it) | No | Provision |

## Where set and the secret rule

- Local: `.env`, read by `npm run dev`.
- Deployed, plain variables: the `APP_ENV` secret.
- `IP_HASH_SECRET` goes in Secret Manager. `.atlas/deploy.sh` has no `--set-secrets` step, so mounting it on the service is a manual or DevOps step. Do not put it in `APP_ENV`.
- `IAP_CLIENT_ID` is a secret. Set it through the deploy secret store and never commit it.

## Redeploy

Merge to `main`, or re-run the Deploy workflow from the Actions tab (`workflow_dispatch`). The concurrency group `cloud-deploy` does not cancel a run in progress.

## Rollback

Either shift traffic to the previous revision:

```bash
gcloud run revisions list --service arch-2026122910245-7a6ef --region us-central1
gcloud run services update-traffic arch-2026122910245-7a6ef \
  --region us-central1 --to-revisions <previous-revision>=100
```

Take `<previous-revision>` from the `revisions list` output. Or revert the commit on `main` and let the workflow redeploy.

Then verify:

```bash
npm run smoke
```

A pass means every endpoint check passed and the live browser check passed. If it prints `FAILED`, roll back again or escalate.

For a non-default URL: `npm run smoke -- <url> [--plain-http]`.
It needs `playwright`: `npm install --no-save playwright@1.64.1 && npx playwright install --with-deps chromium`.

The next merge to `main` deploys a new image and takes 100% of traffic again.

## Backup

Firestore holds only consent receipts, feedback and counters. Point-in-time recovery is a DevOps-bot decision and is not confirmed enabled.

## Alerts

Defined in `infra/monitoring.tf`. Alert names below match the policy `display_name`.

| Alert | Fires when | Who acts | First step |
|---|---|---|---|
| Uptime `/health` failing | `/health` check fails for 5 min | DevOps owner | Open the service in Cloud Run and read the latest revision status. |
| 5xx ratio above 5% | 5xx share of requests is above 5% for 5 min | DevOps owner | Read the latest revision error logs, then use the Rollback commands. |
| `/api/report` p95 latency above 40 s | `/api/report` p95 duration is above 40 s for 10 min | On-call engineer | Check model call latency in the request logs for `/api/report`. |
| `cap_global` hit | Any log entry with `errorCode` `cap_global` | DevOps owner | Check report volume and spend, then decide on the kill switch. |
| Budget 50% | Spend reaches 50% of ₹5,000 in the month | DevOps owner | Compare spend with expected pilot traffic. |
| Budget 90% | Spend reaches 90% of ₹5,000 in the month | DevOps owner and on-call engineer | Find the cost driver in Billing reports. |
| Budget 100% | Spend reaches 100% of ₹5,000 in the month | DevOps owner | Use the kill switch: set `REAL_USER_TESTING_ENABLED=false` through `APP_ENV` and redeploy, or shift traffic with the Rollback commands. |

Notes:

- Thresholds are estimates to confirm.
- Alerts deploy but notify nobody until `alert_email` is set; the team has not picked an address yet.
- Budget is not created until `billing_account` is set. It needs the `billingbudgets.googleapis.com` API enabled and a billing-admin role for whoever applies. IAM is not managed here.
- The `/api/report` latency metric reads `route` and `durationMs` from the request log line. If the request-log exclusion from the pre-launch checklist drops those lines, this alert has no data.

## Pre-launch checklist

- [ ] Logging exclusion: request logs excluded from the log bucket
- [ ] IAM: service accounts and roles reviewed, least privilege
- [ ] IAP: protects the admin service
- [ ] Vertex AI retention: prompt and response retention verified
- [ ] Caching: no caching of personal or report responses
- [ ] Abuse logging: caps and rate-limit events are logged without personal data

DevOps and Security sign this off.

- DevOps. Name: ________ Date: ________
- Security. Name: ________ Date: ________

## Gaps vs approved architecture

For the DevOps bot owner.

- Region is `us-central1` (`-uc`), not `asia-south1`.
- Deploys use GitHub Actions with the stored `GCP_CREDENTIALS` key, not Cloud Build with a service identity. `cloudbuild.yaml` exists in the repo but is not what deploys.
- Only one service exists. `wellness-study` and `wellness-admin` (IAP-protected) are missing.
- Firestore and the regional log bucket with request-log exclusion are not listed as provisioned. The budget is defined in `infra/monitoring.tf`, and only created once `billing_account` is set. `infra/INFRA.md` lists only `cloud_run` and `artifact_registry`.
- Real-user testing stays blocked until these close.
