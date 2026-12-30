// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SessionProvider, useSession } from '@/lib/session';
import { go } from '@/lib/router';
import { track } from '@/lib/track';
import { Consent } from './consent';

// AI-Pilot [AAP-832]: consent states, double-submit guard and success routing
vi.mock('@/lib/router', () => ({ go: vi.fn() }));
vi.mock('@/lib/track', () => ({ track: vi.fn() }));

beforeAll(() => {
  // AI-Pilot [AAP-832]: happy-dom leaves cancelled WAAPI finished promises unhandled (browsers mark them handled); use motion's JS animations
  delete (Element.prototype as Partial<Element>).animate;
  window.matchMedia = ((query: string) => ({
    matches: query.includes('prefers-reduced-motion'), media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.mocked(go).mockClear(); vi.mocked(track).mockClear(); });

const cfg = { pilotOpen: true, synthetic: false, noticeVersion: '0.1.0-draft', privacyContactEmail: null };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function mockFetch(config: object, consent: () => Promise<Response> | Response = () => json(201, { receiptId: 'WR-0123456789ABCDEFGHJKMNPQRS' })) {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => (url === '/api/config' ? json(200, config) : consent()));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const consentCalls = (f: ReturnType<typeof mockFetch>) => f.mock.calls.filter(([u]) => u === '/api/consent');
const button = () => screen.getByRole('button', { name: /agree and continue/i });
const tickBoth = () => {
  fireEvent.click(screen.getByLabelText('I am 18 or older.'));
  fireEvent.click(screen.getByLabelText(/I agree to share/));
};

function Probe() { return <output data-testid="receipt">{useSession().consentReceiptId}</output>; }
const renderScreen = () => render(<SessionProvider><Consent /><Probe /></SessionProvider>);

describe('Consent', () => {
  it('keeps the button disabled until both boxes are ticked', async () => {
    mockFetch(cfg);
    renderScreen();
    await screen.findByText('Tick both boxes to continue.');
    expect(button()).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByLabelText('I am 18 or older.'));
    expect(button()).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByLabelText(/I agree to share/));
    expect(button()).toHaveProperty('disabled', false);
  });

  it('shows the pilot-closed panel and no form when the pilot is closed and not synthetic', async () => {
    mockFetch({ ...cfg, pilotOpen: false });
    renderScreen();
    await screen.findByText('The pilot is not open yet');
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: /agree and continue/i })).toBeNull();
  });

  it('shows the synthetic banner and the form in synthetic mode', async () => {
    mockFetch({ ...cfg, pilotOpen: false, synthetic: true, privacyContactEmail: 'privacy@example.org' });
    renderScreen();
    expect((await screen.findByRole('status')).textContent).toContain('Synthetic data only');
    expect(button()).toBeTruthy();
    expect(screen.getByRole('link', { name: 'privacy@example.org' }).getAttribute('href')).toBe('mailto:privacy@example.org');
  });

  it('sends one POST on a double click, stores the receipt, tracks once and routes to about-you', async () => {
    let release!: (r: Response) => void;
    const f = mockFetch(cfg, () => new Promise<Response>(r => { release = r; }));
    renderScreen();
    await screen.findByText('Tick both boxes to continue.');
    tickBoth();
    fireEvent.click(button());
    fireEvent.click(button());
    await waitFor(() => expect(consentCalls(f)).toHaveLength(1));
    expect(JSON.parse(consentCalls(f)[0][1]!.body as string)).toEqual({ noticeVersion: '0.1.0-draft', ageConfirmed: true });
    release(json(201, { receiptId: 'WR-0123456789ABCDEFGHJKMNPQRS' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('about-you'));
    expect(consentCalls(f)).toHaveLength(1);
    expect(screen.getByTestId('receipt').textContent).toBe('WR-0123456789ABCDEFGHJKMNPQRS');
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('consented');
    expect(vi.mocked(track).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(go).mock.invocationCallOrder[0]);
  });

  it('shows a focused alert with Try again on a server error, and retry resends', async () => {
    let n = 0;
    const f = mockFetch(cfg, () => (n++ === 0 ? json(500, { error: 'internal' }) : json(201, { receiptId: 'WR-0123456789ABCDEFGHJKMNPQRS' })));
    renderScreen();
    await screen.findByText('Tick both boxes to continue.');
    tickBoth();
    fireEvent.click(button());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('We could not record your consent');
    expect(document.activeElement).toBe(alert);
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('about-you'));
    expect(consentCalls(f)).toHaveLength(2);
  });

  it('shows rate-limited copy with no retry on 429', async () => {
    mockFetch(cfg, () => json(429, { error: 'rate_limited' }));
    renderScreen();
    await screen.findByText('Tick both boxes to continue.');
    tickBoth();
    fireEvent.click(button());
    expect((await screen.findByRole('alert')).textContent).toContain('Many people are joining right now');
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
  });

  it('switches to the closed panel on 503 pilot_closed', async () => {
    mockFetch(cfg, () => json(503, { error: 'pilot_closed' }));
    renderScreen();
    await screen.findByText('Tick both boxes to continue.');
    tickBoth();
    fireEvent.click(button());
    await screen.findByText('The pilot is not open yet');
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('shows Try again when config fails to load, and retry loads it', async () => {
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(async () => (n++ === 0 ? Promise.reject(new TypeError('offline')) : json(200, cfg))));
    renderScreen();
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    await screen.findByText('Tick both boxes to continue.');
  });
});
