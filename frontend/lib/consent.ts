// AI-Pilot [AAP-832]: pure helpers for GET /api/config and POST /api/consent
export type PilotConfig = { pilotOpen: boolean; synthetic: boolean; noticeVersion: string; privacyContactEmail: string | null };

export class ConsentError extends Error {
  constructor(public status: number, public code?: string) {
    super(`consent_${status}`);
  }
}

async function errorCode(res: Response): Promise<string | undefined> {
  try {
    const body = await res.json();
    return typeof body?.error === 'string' ? body.error : undefined;
  } catch {
    return undefined;
  }
}

// Resolves on 200; throws ConsentError (status 0 on network failure) otherwise.
export async function getConfig(): Promise<PilotConfig> {
  let res: Response;
  try {
    res = await fetch('/api/config', { credentials: 'omit' });
  } catch {
    throw new ConsentError(0);
  }
  if (res.status !== 200) throw new ConsentError(res.status);
  try {
    return (await res.json()) as PilotConfig;
  } catch {
    throw new ConsentError(0);
  }
}

// Resolves to the receipt ID on 201; throws ConsentError (status 0 on network failure) otherwise.
export async function sendConsent(noticeVersion: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch('/api/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ noticeVersion, ageConfirmed: true }),
      credentials: 'omit',
    });
  } catch {
    throw new ConsentError(0);
  }
  if (res.status !== 201) throw new ConsentError(res.status, await errorCode(res));
  try {
    const { receiptId } = await res.json();
    if (typeof receiptId === 'string') return receiptId;
  } catch {}
  throw new ConsentError(0);
}
