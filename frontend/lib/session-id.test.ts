// AI-Pilot [AAP-840]: session id works without crypto.randomUUID
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newSessionId } from './session-id';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('newSessionId', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns a valid v4 UUID when crypto.randomUUID is missing', () => {
    vi.stubGlobal('crypto', { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto) });
    expect((crypto as { randomUUID?: unknown }).randomUUID).toBeUndefined();
    const id = newSessionId();
    expect(id).toMatch(V4);
    expect(newSessionId()).not.toBe(id);
  });
});
