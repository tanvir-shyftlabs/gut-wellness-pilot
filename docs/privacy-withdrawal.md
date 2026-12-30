# Privacy withdrawal runbook

> **Email intake is disabled.** Do not accept withdrawal requests by email until the privacy-mailbox India-residency gate is approved.

An operator withdraws one consent receipt per request. Never ask the requester for personal data beyond the receipt ID.

## Steps

1. **One-time setup.** Sign in with your own Google account, never a service-account key:

   ```bash
   gcloud auth login
   gcloud auth application-default login
   ```

   Set `WITHDRAW_API_URL` (the admin service origin; the script adds `/api/admin/consent/withdraw`) and `IAP_CLIENT_ID` (the IAP OAuth client ID). Take both values from the deploy; see [DEPLOY.md](DEPLOY.md).
2. **Acknowledge within 24 hours** of the request.
3. **Require an exact receipt-ID match.** The ID looks like `WR-` plus 26 characters. No fuzzy matching, no guessing.
4. **Run the script:**

   ```bash
   npm run withdraw-consent -- <receiptId>
   ```

5. **Read the exit code:**

   | Exit code | Meaning | Action |
   | --- | --- | --- |
   | 0 | Withdrawn, or already withdrawn | Done. |
   | 1 | Receipt not found | Ask the requester to re-check the ID. Never ask for more personal data. |
   | 2 | Auth, input or other error | Read the stderr line, fix it, re-run. The call is idempotent. |

6. **Paste the one result line** (stdout) into the checklist.
7. **Send confirmation within 72 hours** of the request.
8. **Delete the request and its correspondence promptly**, subject to legal retention.
