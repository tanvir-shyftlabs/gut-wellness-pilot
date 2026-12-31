// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { go } from '@/lib/router';
import type { Session } from '@/lib/session';
import { Generating } from './generating';

// AI-Pilot [AAP-836]: generating states for every POST /api/report outcome, once-only call, empty-session redirect
vi.mock('@/lib/router', () => ({ go: vi.fn() }));
const session = vi.hoisted(() => ({ current: null as unknown as Session }));
vi.mock('@/lib/session', () => ({ useSession: () => session.current }));

beforeAll(() => {
  // happy-dom leaves cancelled WAAPI finished promises unhandled (browsers mark them handled); use motion's JS animations
  delete (Element.prototype as Partial<Element>).animate;
  window.matchMedia = ((query: string) => ({
    matches: query.includes('prefers-reduced-motion'), media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

const setReport = vi.fn();
beforeEach(() => {
  session.current = {
    sessionId: '5b0f0c8e-2a51-4a59-9b0a-3f3d8a0c1e11',
    consentReceiptId: 'WR-0123456789ABCDEFGHJKMNPQRS',
    basics: { age: 34, gender: 'Female', heightCm: 160, weightKg: 55 },
    diet: 'Vegetarian',
    answers: { 'largest-meal': ['largest-meal-lunch'] },
    report: null,
    setConsentReceiptId: vi.fn(), setBasics: vi.fn(), setDiet: vi.fn(), setAnswers: vi.fn(), otherText: {}, setOtherText: vi.fn(), reset: vi.fn(), setReport,
  };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.mocked(go).mockClear(); setReport.mockClear(); });

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const report = {
  contentVersion: '0.1.0', scores: { meals: 0 }, redFlags: [], concerns: ['c'],
  dietPlan: { label: 'Vegetarian plan', days: [{ day: 1, meals: [{ name: 'Lunch', items: ['Dal'], nonVeg: false }] }] }, lifestyle: ['l'], disclaimer: 'd',
};

function mockFetch(...replies: (() => Promise<Response> | Response)[]) {
  let n = 0;
  const f = vi.fn(async (_url: string, _init?: RequestInit) => replies[Math.min(n++, replies.length - 1)]());
  vi.stubGlobal('fetch', f);
  return f;
}

const retryButton = () => screen.queryByRole('button', { name: /retry/i });

describe('Generating', () => {
  it('shows progress with an aria-live status while the report is made', async () => {
    mockFetch(() => new Promise<Response>(() => {}));
    render(<Generating />);
    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toBe('Checking your answers for safety flags');
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('posts exactly once under StrictMode, stores the report and goes to report on 200', async () => {
    const f = mockFetch(() => json(200, report));
    render(<StrictMode><Generating /></StrictMode>);
    await waitFor(() => expect(go).toHaveBeenCalledWith('report'));
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0][0]).toBe('/api/report');
    expect(JSON.parse(f.mock.calls[0][1]!.body as string)).toMatchObject({ diet: 'vegetarian', basics: { age: 34, gender: 'female', bmi: 21.5 } });
    expect(setReport).toHaveBeenCalledWith(report);
  });

  it('shows the try-tomorrow message and no Retry on a global 429', async () => {
    mockFetch(() => json(429, { error: 'rate_limited', scope: 'global' }));
    render(<Generating />);
    expect((await screen.findByRole('alert')).textContent).toContain("Today's reports are used up, please try tomorrow.");
    expect(retryButton()).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('shows the session limit message and no Retry on a session 429', async () => {
    mockFetch(() => json(429, { error: 'rate_limited', scope: 'session' }));
    render(<Generating />);
    expect((await screen.findByRole('alert')).textContent).toContain('You have reached the report limit for this session.');
    expect(retryButton()).toBeNull();
  });

  it('shows the wait message and no Retry on a per-IP 429', async () => {
    mockFetch(() => json(429, { error: 'rate_limited', scope: 'ip' }));
    render(<Generating />);
    expect((await screen.findByRole('alert')).textContent).toContain('Please wait a few minutes');
    expect(retryButton()).toBeNull();
  });

  it.each(['reports_disabled', 'pilot_closed'])('shows the not-available message and no Retry on 503 %s', async code => {
    mockFetch(() => json(503, { error: code }));
    render(<Generating />);
    expect((await screen.findByRole('alert')).textContent).toContain('Reports are not available right now.');
    expect(retryButton()).toBeNull();
  });

  it('links back to about-you and offers no Retry on 400', async () => {
    mockFetch(() => json(400, { error: 'invalid_input' }));
    render(<Generating />);
    expect((await screen.findByRole('alert')).textContent).toContain('Something in your answers was not accepted.');
    expect(retryButton()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Check your details' }));
    expect(go).toHaveBeenCalledWith('about-you');
  });

  it.each([
    ['502', () => json(502, { error: 'generation_failed' })],
    ['a network failure', () => Promise.reject(new TypeError('offline'))],
  ])('shows Retry labelled as counting toward the limit on %s, and Retry posts once per click', async (_name, fail) => {
    let release!: (r: Response) => void;
    const f = mockFetch(fail, () => new Promise<Response>(r => { release = r; }));
    render(<Generating />);
    const button = await screen.findByRole('button', { name: /retry/i });
    expect(button.getAttribute('aria-describedby')).toBe('retry-note');
    expect(screen.getByText('Retrying counts toward the daily limit')).toBeTruthy();
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retrying…' })).toHaveProperty('disabled', true));
    expect(f).toHaveBeenCalledTimes(2);
    release(json(200, report));
    await waitFor(() => expect(go).toHaveBeenCalledWith('report'));
  });

  it.each([
    ['consent', { consentReceiptId: undefined }],
    ['diet', { diet: null }],
    ['age', { basics: { age: null, gender: 'Female', heightCm: 160, weightKg: 55 } }],
    ['height', { basics: { age: 34, gender: 'Female', heightCm: null, weightKg: 55 } }],
    ['weight', { basics: { age: 34, gender: 'Female', heightCm: 160, weightKg: null } }],
  ])('redirects to welcome without a request when %s is missing', async (_name, patch) => {
    session.current = { ...session.current, ...patch } as Session;
    const f = mockFetch(() => json(200, report));
    render(<Generating />);
    await waitFor(() => expect(go).toHaveBeenCalledWith('welcome'));
    expect(f).not.toHaveBeenCalled();
  });
});
