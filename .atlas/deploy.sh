#!/usr/bin/env bash
# Deploys this repo. Written by Atlas (docs/GREENFIELD_TERRAFORM.md); run by .github/workflows/deploy.yml.
# Needs: gcloud, docker, jq, and the variables checked below.
set -euo pipefail
for v in GCP_PROJECT_ID GCP_REGION GCP_IMAGE_REPOSITORY GCP_SERVICE APP_URL GCP_CREDENTIALS; do
  [ -n "${!v:-}" ] || { echo "deploy: $v is not set" >&2; exit 2; }
done
KEY_FILE=$(mktemp)
trap 'rm -f "$KEY_FILE"' EXIT
printf '%s' "$GCP_CREDENTIALS" > "$KEY_FILE"
gcloud auth activate-service-account --key-file="$KEY_FILE" --quiet
gcloud config set project "$GCP_PROJECT_ID" --quiet
# Values entered with the Atlas env form: a JSON object in the APP_ENV secret (null removes a name).
APP_ENV_FILE=""
if [ -n "${APP_ENV:-}" ]; then
  APP_ENV_FILE="$(mktemp)"
  printf '%s' "$APP_ENV" | jq -e 'if type == "object" then map_values(if . == null then null else tostring end) else error("not an object") end' > "$APP_ENV_FILE" \
    || { echo "deploy: the APP_ENV secret is not a JSON object" >&2; exit 2; }
  # GitHub masks the secret as a whole; this hides each value in it too. Very short values are left readable.
  if [ "${GITHUB_ACTIONS:-}" = true ]; then
    jq -r '.[] | select(. != null and length > 3) | gsub("%"; "%25") | gsub("\r"; "%0D") | gsub("\n"; "%0A") | "::add-mask::" + .' "$APP_ENV_FILE"
  fi
fi
gcloud auth configure-docker "${GCP_IMAGE_REPOSITORY%%/*}" --quiet
test -f Dockerfile || { echo "deploy: there is no Dockerfile at the repo root" >&2; exit 1; }
TAG="${IMAGE_TAG:-$(git rev-parse --short HEAD 2>/dev/null || echo build)-$(date +%s)}"
IMAGE="$GCP_IMAGE_REPOSITORY/app:$TAG"
docker build --platform linux/amd64 -t "$IMAGE" .
docker push "$IMAGE"
GCP_ENV=()
if [ -n "$APP_ENV_FILE" ]; then
  # "^@#@^" makes "@#@" the separator, so a value may hold a comma.
  SET=$(jq -r '[to_entries[] | select(.value != null) | "\(.key)=\(.value)"] | join("@#@")' "$APP_ENV_FILE")
  GONE=$(jq -r '[to_entries[] | select(.value == null) | .key] | join(",")' "$APP_ENV_FILE")
  [ -n "$SET" ] && GCP_ENV+=(--update-env-vars "^@#@^$SET")
  [ -n "$GONE" ] && GCP_ENV+=(--remove-env-vars "$GONE")
fi
gcloud run services update "$GCP_SERVICE" --image "$IMAGE" --region "$GCP_REGION" ${GCP_ENV[@]+"${GCP_ENV[@]}"} --quiet
# AI-Pilot [AAP-848]: same image on the IAP study/admin services; unset names are skipped.
# Runs after the participant update, so a failure here never blocks it, and set -e fails the job
# before the poll below. No GCP_ENV: APP_ENV holds participant values only. Not polled: IAP refuses anonymous requests.
for svc in "${GCP_STUDY_SERVICE:-}" "${GCP_ADMIN_SERVICE:-}"; do
  if [ -z "$svc" ]; then echo "deploy: study/admin service not configured, skipped"; continue; fi
  gcloud run services update "$svc" --image "$IMAGE" --region "$GCP_REGION" --quiet
done
for attempt in $(seq 1 60); do
  CODE=$(curl -s -o /dev/null -m 10 -w "%{http_code}" "$APP_URL" || true)
  case "$CODE" in [234]??) echo "deploy: $APP_URL answers $CODE"; exit 0 ;; esac
  sleep 10
done
echo "deploy: $APP_URL did not answer in time (last status $CODE)" >&2
exit 1
