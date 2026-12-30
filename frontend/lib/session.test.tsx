// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { getDiet } from '@/data';
import { SessionProvider, useSession, emptyBasics } from './session';

// AI-Pilot [AAP-844]: Finish and clear session wipes everything and issues a new session id
afterEach(cleanup);

describe('session reset', () => {
  it('clears receipt, basics, diet, answers, report and the data.ts diet, and renews sessionId', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <SessionProvider>{children}</SessionProvider>;
    const { result } = renderHook(() => useSession(), { wrapper });
    const oldId = result.current.sessionId;
    act(() => {
      result.current.setConsentReceiptId('WR-0123456789ABCDEFGHJKMNPQRS');
      result.current.setBasics({ age: 30, gender: 'Male', heightCm: 170, weightKg: 70 });
      result.current.setDiet('Vegetarian');
      result.current.setAnswers({ q1: 'a' } as never);
      result.current.setReport({ contentVersion: 'x' } as never);
    });
    expect(result.current.report).not.toBeNull();
    const reset = (result.current as unknown as { reset: () => void }).reset;
    expect(typeof reset).toBe('function');
    act(() => reset());
    const s = result.current;
    expect(s.consentReceiptId).toBeUndefined();
    expect(s.basics).toEqual(emptyBasics);
    expect(s.diet).toBeNull();
    expect(s.answers).toEqual({});
    expect(s.report).toBeNull();
    expect(s.sessionId).not.toBe(oldId);
    expect(getDiet()).toBeNull();
  });
});
