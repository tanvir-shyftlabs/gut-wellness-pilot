// AI-Pilot [AAP-826]: feedback helper tests with fetch stubbed
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPayload, sendFeedback } from './feedback';

afterEach(() => vi.unstubAllGlobals());

describe('buildPayload', () => {
  it('maps ratings and omits unanswered questions', () => {
    expect(buildPayload({ satisfaction: 5, ease: 2 })).toEqual({ ratings: { satisfaction: 5, ease: 2 } });
  });
});

describe('sendFeedback', () => {
  it('resolves on 204 and posts JSON', async () => {
    const f = vi.fn().mockResolvedValue({ status: 204 });
    vi.stubGlobal('fetch', f);
    await expect(sendFeedback({ ratings: { ease: 3 } })).resolves.toBeUndefined();
    expect(f).toHaveBeenCalledWith('/api/feedback', expect.objectContaining({ method: 'POST', body: '{"ratings":{"ease":3}}' }));
  });
  it.each([400, 429])('rejects with status %i', async status => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status }));
    await expect(sendFeedback({ ratings: { ease: 3 } })).rejects.toMatchObject({ status });
  });
  it('rejects with status 0 on network error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(sendFeedback({ ratings: { ease: 3 } })).rejects.toMatchObject({ status: 0 });
  });
});
