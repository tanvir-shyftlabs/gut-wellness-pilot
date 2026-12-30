// AI-Pilot [AAP-826]: pure helpers for the anonymous feedback call
export type FeedbackPayload = { ratings: Record<string, number> };

export class FeedbackError extends Error {
  constructor(public status: number) {
    super(`feedback_${status}`);
  }
}

export function buildPayload(answers: Record<string, number>): FeedbackPayload {
  return { ratings: { ...answers } };
}

// Resolves on 204; throws FeedbackError (status 0 on network failure) otherwise.
export async function sendFeedback(payload: FeedbackPayload): Promise<void> {
  let res: Response;
  try {
    res = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  } catch {
    throw new FeedbackError(0);
  }
  if (res.status !== 204) throw new FeedbackError(res.status);
}
