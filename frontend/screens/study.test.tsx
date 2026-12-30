// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Study } from './study';

// AI-Pilot [AAP-835]: Study screen state, suppression, selector and stale-response tests
beforeAll(() => {
  delete (Element.prototype as Partial<Element>).animate;
  window.matchMedia = ((query: string) => ({
    matches: query.includes('prefers-reduced-motion'), media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const row = (day: string, o: Record<string, number> = {}) => ({
  day, started: 0, consented: 0, completed: 0, pdf_downloaded: 0, client_error: 0, reports_ok: 0, reports_failed: 0,
  cap_hits_global: 0, cap_hits_session: 0, cap_hits_ip: 0, ...o,
});
const dist = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4 };
const body = (o: Record<string, unknown> = {}) => ({
  asOf: 'x', timeZone: 'Asia/Kolkata', unauthenticatedPilotData: true,
  days: [row('2026-12-28', { started: 42, consented: 42, completed: 34, reports_ok: 41, reports_failed: 1, cap_hits_global: 1, cap_hits_session: 2, cap_hits_ip: 4 })],
  completionRate: { numerator: 34, denominator: 42 },
  reportDurationBuckets: { lt5s: 1, s5_10: 2, s10_20: 3, s20_40: 4, gt40s: 5 },
  errorRate: { numerator: 1, denominator: 42 },
  consent: { accepted: 40, withdrawn: 3 },
  ratings: { satisfaction: { distribution: dist }, ease: { suppressed: true }, relevance: { suppressed: true }, usefulness: { suppressed: true } },
  gates: [
    { id: 'a', name: 'Clinical review', status: 'approved', approver: 'Dr Rao', approvedOn: '2026-12-01' },
    { id: 'b', name: 'Privacy review', status: 'pending' },
  ],
  ...o,
});
const ok = (b: unknown) => ({ status: 200, json: async () => b });
const stub = (impl: (url: string) => unknown) => { const f = vi.fn(impl as never); vi.stubGlobal('fetch', f); return f; };

describe('Study', () => {
  it('shows loading while pending', () => {
    stub(() => new Promise(() => {}));
    render(<Study />);
    expect(screen.getByRole('status').textContent).toBe('Loading pilot data…');
  });

  it('shows the empty state for zero days or all-zero rows and keeps gates', async () => {
    stub(() => Promise.resolve(ok(body({ days: [] }))));
    render(<Study />);
    expect(await screen.findByText('No pilot data yet')).toBeTruthy();
    expect(screen.getByText('Privacy review')).toBeTruthy();
    cleanup();
    stub(() => Promise.resolve(ok(body({ days: [row('2026-12-28')] }))));
    render(<Study />);
    expect(await screen.findByText('No pilot data yet')).toBeTruthy();
  });

  it.each([401, 503])('shows the IAP error for %i', async (status) => {
    stub(() => Promise.resolve({ status, json: async () => ({}) }));
    render(<Study />);
    expect((await screen.findByRole('alert')).textContent).toContain('IAP and the study-authorized group');
  });

  it('shows the error state on network failure and retries', async () => {
    const f = stub(() => Promise.reject(new TypeError('net')));
    render(<Study />);
    expect((await screen.findByRole('alert')).textContent).toContain('Check your connection');
    f.mockImplementation((() => Promise.resolve(ok(body()))) as never);
    fireEvent.click(screen.getByText('Retry'));
    expect(await screen.findByText('34 of 42')).toBeTruthy();
  });

  it('renders the success state', async () => {
    stub(() => Promise.resolve(ok(body())));
    render(<Study />);
    expect(await screen.findByText('34 of 42')).toBeTruthy();
    expect(screen.getByText('unauthenticated pilot data')).toBeTruthy();
    expect(screen.getByText('Global 1 · session 2 · IP 4')).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy(); // cap-hit sum
    expect(screen.getByText('40')).toBeTruthy();
    expect(screen.getByText('3 withdrawn')).toBeTruthy();
    const hist = within(screen.getByRole('table', { name: 'Report generation time counts' }));
    expect(hist.getByText('> 40 s').nextSibling?.textContent).toBe('5');
    const gate = screen.getByText('Clinical review').closest('tr')!;
    expect(gate.textContent).toContain('Dr Rao');
    expect(gate.textContent).toContain('2026-12-01');
    expect(screen.getByText('Privacy review').closest('tr')!.textContent).toContain('—');
  });

  it('shows no counts for suppressed ratings', async () => {
    stub(() => Promise.resolve(ok(body())));
    render(<Study />);
    await screen.findByText('34 of 42');
    expect(screen.getAllByText('fewer than 5 responses')).toHaveLength(3);
    const sat = screen.getByText('Overall, how satisfied are you?').parentElement!;
    expect(sat.textContent).toContain('5 of 5');
    const ease = screen.getByText('How easy was it to finish the questions?').parentElement!;
    expect(ease.textContent).toBe('How easy was it to finish the questions?fewer than 5 responses');
  });

  it('refetches with the selected period', async () => {
    const f = stub(() => Promise.resolve(ok(body())));
    render(<Study />);
    await screen.findByText('34 of 42');
    expect(f.mock.calls[0][0]).toBe('/api/study/metrics?days=30');
    fireEvent.click(screen.getByText('Last 7 days'));
    await waitFor(() => expect(f.mock.calls.at(-1)![0]).toBe('/api/study/metrics?days=7'));
    fireEvent.click(screen.getByText('Last 90 days'));
    await waitFor(() => expect(f.mock.calls.at(-1)![0]).toBe('/api/study/metrics?days=90'));
  });

  it('ignores an out-of-order stale response', async () => {
    const pending: Record<string, (v: unknown) => void> = {};
    stub((url) => new Promise(res => { pending[url.split('=')[1]] = res; }));
    render(<Study />);
    fireEvent.click(screen.getByText('Last 7 days'));
    await waitFor(() => expect(pending['7']).toBeTruthy());
    pending['7'](ok(body({ completionRate: { numerator: 1, denominator: 2 } })));
    expect(await screen.findByText('1 of 2')).toBeTruthy();
    pending['30'](ok(body({ completionRate: { numerator: 9, denominator: 9 } })));
    await new Promise(r => setTimeout(r, 20));
    expect(screen.queryByText('9 of 9')).toBeNull();
  });

  it('guards a zero denominator', async () => {
    stub(() => Promise.resolve(ok(body({ completionRate: { numerator: 0, denominator: 0 }, errorRate: { numerator: 0, denominator: 0 } }))));
    render(<Study />);
    await screen.findByText('Assessment completion');
    expect(document.body.textContent).not.toContain('NaN');
  });
});
