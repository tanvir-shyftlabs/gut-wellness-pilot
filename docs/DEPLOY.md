# Deploying gut-wellness-pilot

The app is live at `https://arch-2026122910245-7a6ef-mdkfn2i2tq-uc.a.run.app` on Google Cloud Run, listening on `$PORT=8080`. Infrastructure is described in [infra/INFRA.md](../infra/INFRA.md). Real-user testing stays blocked until the gaps at the end of this page close.

## What exists

- `.github/workflows/deploy.yml` runs on push to `main` and on `workflow_dispatch`.
- The `deploy` job runs `.atlas/deploy.sh`. It builds the root `Dockerfile` and pushes the image to Artifact Registry `projects/smooth-ace-479910-g0/locations/us-central1/repositories/arch-2026122910245-7a6ef`. It then runs `gcloud run services update arch-2026122910245-7a6ef`, puts the same image on the study and admin services when `GCP_STUDY_SERVICE` and `GCP_ADMIN_SERVICE` are set, and polls `APP_URL` until it answers 2xx to 4xx. The study and admin services are not polled: IAP refuses anonymous requests.
- The `live-check` job runs `.atlas/live-check.mjs` in a browser and fails on a broken page.
- Infrastructure lives in `infra/` (see `infra/INFRA.md`).

## Settings

The `deploy` job is skipped unless the first five repo variables are set. `GCP_STUDY_SERVICE` and `GCP_ADMIN_SERVICE` are optional: when one is empty, its service is skipped and the participant deploy still runs.

| Name | Kind | Purpose |
|---|---|---|
| `GCP_PROJECT_ID` | Repo variable | Google Cloud project |
| `GCP_REGION` | Repo variable | Cloud Run region |
| `GCP_IMAGE_REPOSITORY` | Repo variable | Artifact Registry repository |
| `GCP_SERVICE` | Repo variable | Cloud Run service name |
| `APP_URL` | Repo variable | URL polled after deploy and opened by `live-check` |
| `GCP_STUDY_SERVICE` | Repo variable, optional | Study service name (`arch-2026122910245-7a6ef-study`). Empty skips it. |
| `GCP_ADMIN_SERVICE` | Repo variable, optional | Admin service name (`arch-2026122910245-7a6ef-admin`). Empty skips it. |
| `GCP_CREDENTIALS` | Secret, `gcp-deploy` environment | Cloud key used to deploy |
| `APP_ENV` | Secret, `gcp-deploy` environment | JSON object of env var values for the service |

Terraform variables in `infra/` for monitoring, set in the tfvars file and never in code: `alert_email` (notification email), `billing_account` (billing account id) and `create_budget` (default `true`).

Terraform variables for the study and admin services, set in `infra/envs/production.tfvars` (none of them is a secret):

| Name | Required | Value |
|---|---|---|
| `study_service_account_email` | Yes | `wellness-study@smooth-ace-479910-g0.iam.gserviceaccount.com` (Part B step 1) |
| `admin_service_account_email` | Yes | `wellness-admin@smooth-ace-479910-g0.iam.gserviceaccount.com` (Part B step 1) |
| `study_iap_audience` | No, default empty | Signed Header JWT Audience of the study service (Part B step 6) |
| `admin_iap_audience` | No, default empty | Signed Header JWT Audience of the admin service (Part B step 6) |

While an audience is empty, that service answers `503 not_configured` on its staff routes (fails closed). The study and admin services get only `APP_MODE`, `GCP_PROJECT` and `IAP_AUDIENCE` from Terraform. `APP_ENV` is never applied to them.

`APP_ENV` is applied with `--update-env-vars`. A name with the value `null` is removed with `--remove-env-vars`. Values are never written in this repo.

## Environment variables

Names match `.env.example`.

| Name | Purpose | Secret? | Where set |
|---|---|---|---|
| `APP_MODE` | App mode flag | No | `.env` locally, `APP_ENV` deployed |
| `GCP_PROJECT` | GCP project id | No | `.env` locally, `APP_ENV` deployed |
| `FIRESTORE_EMULATOR_HOST` | Firestore emulator host:port | No | Local only, never set on the service |
| `GEMINI_API_KEY` | Gemini API key for report generation | Yes | Secret Manager or a secret env (see below), never `APP_ENV` |
| `GEMINI_MODELS` | Gemini models, comma-separated, tried in order (no default) | No | `.env` locally, `APP_ENV` deployed |
| `AI_FAKE` | Return the sample report, no Gemini call | No | `.env` locally, `APP_ENV` deployed |
| `REAL_USER_TESTING_ENABLED` | Allow real participants | No | `.env` locally, `APP_ENV` deployed |
| `SYNTHETIC_MODE` | Synthetic data only | No | `.env` locally, `APP_ENV` deployed |
| `REPORT_DAILY_CAP` | Daily cap on reports | No | `.env` locally, `APP_ENV` deployed |
| `REPORT_SESSION_CAP` | Per-session cap on reports | No | `.env` locally, `APP_ENV` deployed |
| `IP_RATE_LIMIT_ENABLED` | Per-IP rate limiting | No | `.env` locally, `APP_ENV` deployed |
| `REPORT_IP_PER_MIN` | Report requests per IP per minute | No | `.env` locally, `APP_ENV` deployed |
| `REPORT_MAX_OUTPUT_TOKENS` | Max output tokens per report (default 8192, enough for the 7-day plan) | No | `.env` locally, `APP_ENV` deployed |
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
- `GEMINI_API_KEY` goes in Secret Manager the same way as `IP_HASH_SECRET`. Never put it in `APP_ENV`. Without it (or without `GEMINI_MODELS`), `/api/report` answers `503 not_configured` and `/health` stays 200. Each model call waits at most 60 s, at most 2 calls per report (120 s, under the Cloud Run default request timeout of 300 s); a 400, 403, 404, 429, 500, 503 or timeout moves to the next model.
- `REAL_USER_TESTING_ENABLED=true` blocks report generation (`503 ai_blocked_real_users`) unless `AI_FAKE=true`, because free-tier Gemini content may be used by Google. See [ADR 0007](adr/0007-gemini-api-key-for-reports.md).
- `IP_HASH_SECRET` goes in Secret Manager. `.atlas/deploy.sh` has no `--set-secrets` step, so mounting it on the service is a manual or DevOps step. Do not put it in `APP_ENV`.
- `IAP_CLIENT_ID` is a secret. Set it through the deploy secret store and never commit it.

## Part B: study and admin services (Google Cloud steps)

Done once by a person with Owner (or IAM Admin plus Cloud Run Admin) on `smooth-ace-479910-g0`. Merging the PR does not create the services. Replace `<study-group>` and `<privacy-group>` with the Google groups once the open questions below are answered.

```bash
PROJECT=smooth-ace-479910-g0
REGION=us-central1
STUDY=arch-2026122910245-7a6ef-study
ADMIN=arch-2026122910245-7a6ef-admin
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
```

1. Create the two service accounts and grant Firestore access (study reads, admin writes):

   ```bash
   gcloud iam service-accounts create wellness-study --project "$PROJECT" --display-name "Wellness study dashboard"
   gcloud iam service-accounts create wellness-admin --project "$PROJECT" --display-name "Wellness admin withdrawal"
   gcloud projects add-iam-policy-binding "$PROJECT" \
     --member "serviceAccount:wellness-study@$PROJECT.iam.gserviceaccount.com" --role roles/datastore.viewer
   gcloud projects add-iam-policy-binding "$PROJECT" \
     --member "serviceAccount:wellness-admin@$PROJECT.iam.gserviceaccount.com" --role roles/datastore.user
   ```

2. Enable IAP and create its service agent:

   ```bash
   gcloud services enable iap.googleapis.com --project "$PROJECT"
   gcloud beta services identity create --service iap.googleapis.com --project "$PROJECT"
   ```

3. Add both emails to `infra/envs/production.tfvars` and leave the audiences empty. Then review the plan and apply it. The plan must add the two services with `iap_enabled = true` and show no change to `cloud_run`:

   ```hcl
   study_service_account_email = "wellness-study@smooth-ace-479910-g0.iam.gserviceaccount.com"
   admin_service_account_email = "wellness-admin@smooth-ace-479910-g0.iam.gserviceaccount.com"
   ```

   ```bash
   terraform -chdir=infra init -backend-config=envs/production.backend.hcl
   terraform -chdir=infra plan -var-file=envs/production.tfvars -out=tfplan
   terraform -chdir=infra apply tfplan
   terraform -chdir=infra output cloud_run_study
   terraform -chdir=infra output cloud_run_admin
   ```

   Terraform turns IAP on (`iap_enabled = true`). Do not turn it on or off by hand.

4. Let the IAP service agent invoke both services:

   ```bash
   for SVC in "$STUDY" "$ADMIN"; do
     gcloud run services add-iam-policy-binding "$SVC" --region "$REGION" --project "$PROJECT" \
       --member "serviceAccount:service-$PROJECT_NUMBER@gcp-sa-iap.iam.gserviceaccount.com" \
       --role roles/run.invoker
   done
   ```

5. Give access through IAP: the study group on study, and the privacy and compliance group on admin:

   ```bash
   gcloud beta iap web add-iam-policy-binding --project "$PROJECT" \
     --resource-type cloud-run --service "$STUDY" --region "$REGION" \
     --member "group:<study-group>" --role roles/iap.httpsResourceAccessor
   gcloud beta iap web add-iam-policy-binding --project "$PROJECT" \
     --resource-type cloud-run --service "$ADMIN" --region "$REGION" \
     --member "group:<privacy-group>" --role roles/iap.httpsResourceAccessor
   ```

6. Copy each service's Signed Header JWT Audience from Security > Identity-Aware Proxy into `infra/envs/production.tfvars`, then plan and apply again. The audience looks like `/projects/<project-number>/locations/us-central1/services/<service>`. Do not set `IAP_AUDIENCE` with `gcloud run services update`, because the next apply reverts it.

   ```hcl
   study_iap_audience = "<study service Signed Header JWT Audience>"
   admin_iap_audience = "<admin service Signed Header JWT Audience>"
   ```

7. Set the repo variables `GCP_STUDY_SERVICE=arch-2026122910245-7a6ef-study` and `GCP_ADMIN_SERVICE=arch-2026122910245-7a6ef-admin`. Then re-run the Deploy workflow so both services get the current image.

8. Give `WITHDRAW_API_URL` and `IAP_CLIENT_ID` to the staff who run the withdrawal script, through the deploy secret store. `WITHDRAW_API_URL` is the `url` in `terraform -chdir=infra output cloud_run_admin`. See [privacy-withdrawal.md](privacy-withdrawal.md).

### Verify

```bash
# No public invoker on either service: allUsers must not appear.
gcloud run services get-iam-policy "$STUDY" --region "$REGION" --project "$PROJECT"
gcloud run services get-iam-policy "$ADMIN" --region "$REGION" --project "$PROJECT"
# Same image on all three services.
for SVC in arch-2026122910245-7a6ef "$STUDY" "$ADMIN"; do
  gcloud run services describe "$SVC" --region "$REGION" --project "$PROJECT" \
    --format='value(spec.template.spec.containers[0].image)'
done
# A second plan shows no change to iap_enabled.
terraform -chdir=infra plan -var-file=envs/production.tfvars
```

Then check by hand:

- Signed in as a member of `<study-group>`, the study URL shows the Pilot health dashboard.
- Signed out, or signed in as a non-member, both services refuse the request.
- The participant app returns 404 for `/study`, `/api/study/metrics` and `/api/admin/consent/withdraw`.
- On the admin service, `/` returns 404.
- `npm run withdraw-consent -- <test receiptId>` prints `withdrawn ...`, and a second run prints `already withdrawn ...`.

### Open questions

- Which Google group may open the study dashboard (`<study-group>`)?
- Which Google group may withdraw consent (`<privacy-group>`)?

## Redeploy

Merge to `main`, or re-run the Deploy workflow from the Actions tab (`workflow_dispatch`). The concurrency group `cloud-deploy` does not cancel a run in progress.

## Rollback

### Participant service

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

### Study service

```bash
gcloud run revisions list --service arch-2026122910245-7a6ef-study --region us-central1
gcloud run services update-traffic arch-2026122910245-7a6ef-study \
  --region us-central1 --to-revisions <previous-revision>=100
```

### Admin service

```bash
gcloud run revisions list --service arch-2026122910245-7a6ef-admin --region us-central1
gcloud run services update-traffic arch-2026122910245-7a6ef-admin \
  --region us-central1 --to-revisions <previous-revision>=100
```

### Stop rolling to the study and admin services

Clear the `GCP_STUDY_SERVICE` and `GCP_ADMIN_SERVICE` repo variables, and the next deploy skips them. To remove the services, revert the Terraform change and apply with `allow_destroy = true`, because deletion protection is on. Withdrawals already written to Firestore are not undone.

The next merge to `main` deploys a new image to all three services (each one that is configured) and takes 100% of traffic again.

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
- [ ] Gemini API data use: reviewed what Google keeps and uses; real-user reports stay blocked until a separate approved ticket
- [ ] Caching: no caching of personal or report responses
- [ ] Abuse logging: caps and rate-limit events are logged without personal data

DevOps and Security sign this off.

- DevOps. Name: ________ Date: ________
- Security. Name: ________ Date: ________

## Gaps vs approved architecture

For the DevOps bot owner.

- Region is `us-central1` (`-uc`), not `asia-south1`.
- Deploys use GitHub Actions with the stored `GCP_CREDENTIALS` key, not Cloud Build with a service identity. `cloudbuild.yaml` exists in the repo but is not what deploys.
- The study and admin services are defined in `infra/main.tf` as `arch-2026122910245-7a6ef-study` and `arch-2026122910245-7a6ef-admin`, private and behind IAP. They exist only after Part B is applied. Tick "IAP: protects the admin service" in the pre-launch checklist once Part B is verified.
- Firestore and the regional log bucket with request-log exclusion are not listed as provisioned. The budget is defined in `infra/monitoring.tf`, and only created once `billing_account` is set. `infra/INFRA.md` lists only `cloud_run` and `artifact_registry` until the next apply.
- Real-user testing stays blocked until these close.
