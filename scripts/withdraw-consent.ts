// AI-Pilot [AAP-842]: operator CLI to withdraw a consent receipt via the IAP-protected admin API
import { GoogleAuth } from 'google-auth-library';

// Same pattern as bodySchema in backend/src/api/admin-withdraw.js
const RECEIPT_ID = /^WR-[0-9A-HJKMNP-TV-Z]{26}$/;
const ROUTE = '/api/admin/consent/withdraw';
const NOT_SIGNED_IN = 'error: not signed in. Run gcloud auth login, then gcloud auth application-default login';

type Headersish = Headers | Record<string, string>;
export type Deps = {
  env: Record<string, string | undefined>;
  fetch: (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ status: number; json(): Promise<unknown> }>;
  getAuthHeaders: (audience: string) => Promise<Headersish>;
  out: (line: string) => void;
  err: (line: string) => void;
};

// Operator's gcloud user credentials only: never a service-account key file
async function realAuthHeaders(audience: string): Promise<Headersish> {
  const client = await new GoogleAuth().getIdTokenClient(audience);
  return client.getRequestHeaders();
}

const realDeps = (): Deps => ({
  env: process.env,
  fetch: (url, init) => fetch(url, init),
  getAuthHeaders: realAuthHeaders,
  out: (l) => console.log(l),
  err: (l) => console.error(l),
});

export async function run(argv: string[], deps: Deps = realDeps()): Promise<number> {
  const receiptId = argv[0];
  if (argv.length !== 1 || !RECEIPT_ID.test(receiptId)) {
    deps.err('error: receipt ID must look like WR-<26 characters>. Usage: npm run withdraw-consent -- <receiptId>');
    return 2;
  }
  for (const name of ['WITHDRAW_API_URL', 'IAP_CLIENT_ID']) {
    if (!deps.env[name]) {
      deps.err(`error: ${name} is not set`);
      return 2;
    }
  }
  const base = deps.env.WITHDRAW_API_URL!.replace(/\/+$/, '');
  const url = base.endsWith(ROUTE) ? base : base + ROUTE;

  let authorization: string | null;
  try {
    // A key file path would make GoogleAuth use a service account; clear it
    delete deps.env.GOOGLE_APPLICATION_CREDENTIALS;
    authorization = new Headers(await deps.getAuthHeaders(deps.env.IAP_CLIENT_ID!)).get('authorization');
  } catch {
    deps.err(NOT_SIGNED_IN);
    return 2;
  }
  if (!authorization) {
    deps.err(NOT_SIGNED_IN);
    return 2;
  }

  const fail = (reason: string) => {
    deps.err(`error: ${reason}. Safe to re-run; the call is idempotent.`);
    return 2;
  };
  let res;
  try {
    res = await deps.fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authorization },
      body: JSON.stringify({ receiptId }),
    });
  } catch {
    return fail('network error');
  }
  if (res.status === 404) {
    deps.out(`not found ${receiptId}`);
    return 1;
  }
  // AI-Pilot [AAP-848]: IAP refused the token or the caller is not in the allowed group
  if (res.status === 401 || res.status === 403) {
    deps.err(`error: sign-in refused by IAP (HTTP ${res.status}). Check that you are in the privacy and compliance group and that IAP_CLIENT_ID is set; see docs/privacy-withdrawal.md.`);
    return 2;
  }
  if (res.status !== 200) return fail(`HTTP ${res.status}`);
  let body: { withdrawnAt?: unknown; alreadyWithdrawn?: unknown };
  try {
    body = (await res.json()) as typeof body;
  } catch {
    return fail('malformed response');
  }
  if (typeof body?.withdrawnAt !== 'string' || typeof body.alreadyWithdrawn !== 'boolean') {
    return fail('malformed response');
  }
  deps.out(`${body.alreadyWithdrawn ? 'already withdrawn' : 'withdrawn'} ${receiptId} ${body.withdrawnAt}`);
  return 0;
}

if (process.argv[1]?.endsWith('withdraw-consent.ts')) {
  run(process.argv.slice(2)).then((code) => process.exit(code));
}
