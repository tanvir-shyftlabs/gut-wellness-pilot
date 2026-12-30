# Privacy withdrawal runbook

> **Email intake is disabled.** Do not accept withdrawal requests by email until the privacy-mailbox India-residency gate is approved.

An operator withdraws one consent receipt per request. Never ask the requester for personal data beyond the receipt ID.

## Steps

1. **One-time setup.** Sign in with your own Google account, never a service-account key:

   ```bash
   gcloud auth login
   gcloud auth application-default login
   ```

   Set `WITHDRAW_API_URL` (the admin service origin; the script adds `/api/admin/consent/withdraw`) and `IAP_CLIENT_ID` (the IAP OAuth client ID). Take both values from the deploy; see [DEPLOY.md](DEPLOY.md) Part B step 8. You must be in `<privacy-group>`, the group with IAP access to the admin service.

   **Token method.** The script asks Google for an ID token for `IAP_CLIENT_ID` using your application-default user credentials (`target_audience` on the refresh-token grant). It never uses a service-account key, and it clears `GOOGLE_APPLICATION_CREDENTIALS` before signing in. The token is never printed.

   **Not yet verified against the live admin service.** IAP turned on directly in Cloud Run may refuse a token minted through the gcloud OAuth client unless a custom OAuth client is set up. After Part B, run the script once against a test receipt and record the result here:

   | Run | Expected stdout |
   | --- | --- |
   | First | `withdrawn <receiptId> <withdrawnAt>` |
   | Second | `already withdrawn <receiptId> <withdrawnAt>` |

   If it prints `error: sign-in refused by IAP (HTTP 401)` while you are in `<privacy-group>`, IAP rejected the token. Stop. Do not switch to a key file. Open a ticket to move the script to a method IAP accepts, such as a custom OAuth client for IAP or service-account impersonation, and record the working method and its setup commands here.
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
