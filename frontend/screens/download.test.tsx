// @vitest-environment happy-dom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { go } from '@/lib/router';
import { track } from '@/lib/track';
import { buildPlanBlob } from '@/lib/pdf';
import type { Session } from '@/lib/session';
import type { ReportResponse } from '@/lib/report';
import { Download } from './download';

// AI-Pilot [AAP-841]: download states, receipt block, accessible names, save tracking and no extra requests
vi.mock('@/lib/router', () => ({ go: vi.fn() }));
vi.mock('@/lib/track', () => ({ track: vi.fn() }));
vi.mock('@/lib/pdf', () => ({ buildPlanBlob: vi.fn(), pdfFileName: () => 'gut-wellness-plan-2026-12-30.pdf' }));
const session = vi.hoisted(() => ({ current: null as unknown as Session }));
vi.mock('@/lib/session', () => ({ useSession: () => session.current }));

beforeAll(() => {
  // happy-dom leaves cancelled WAAPI finished promises unhandled (browsers mark them handled); use motion's JS animations
  delete (Element.prototype as Partial<Element>).animate;
  window.matchMedia = ((query: string) => ({
    matches: query.includes('prefers-reduced-motion'), media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  URL.createObjectURL = vi.fn(() => 'blob:test');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});

// AI-Pilot [AAP-853]: 7 days x 4 meals; only day 3 dinner is non-vegetarian
const MEALS = ['Breakfast', 'Lunch', 'Evening snack', 'Dinner'];
const week = (items = (name: string, day: number) => [`${name} ${day}`, 'Curd']): ReportResponse['dietPlan']['days'] =>
  Array.from({ length: 7 }, (_, i) => ({
    day: i + 1,
    meals: MEALS.map(name => (i === 2 && name === 'Dinner' ? { name, items: ['Grilled fish', 'Rice'], nonVeg: true } : { name, items: items(name, i + 1), nonVeg: false })),
  }));
// AI-Pilot [AAP-853]: maximum allowed plan, 5 items of 80 characters per meal
const maxWeek = () => week((name, day) => Array.from({ length: 5 }, (_, k) => `${name} ${day}.${k} `.padEnd(80, 'x')));

const report: ReportResponse = {
  contentVersion: '0.1.0',
  scores: { meals: 3, sleep: 0, hydration: 1 },
  redFlags: [{ id: 'blood-in-stool', text: 'Please see a doctor soon.' }],
  consultText: 'Talk to a doctor about these symptoms.',
  concerns: ['Late dinners slow digestion', 'Low water intake'],
  dietPlan: { label: 'Light non-vegetarian plan', days: week() },
  lifestyle: ['Walk for 10 minutes after meals', 'Sleep by 11 pm'],
  disclaimer: 'This report cannot diagnose or treat anything.',
};
const config = { pilotOpen: true, synthetic: false, noticeVersion: 'v1', privacyContactEmail: 'privacy@example.org' };
const fetchMock = vi.fn();
const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

beforeEach(() => {
  session.current = {
    sessionId: '5b0f0c8e-2a51-4a59-9b0a-3f3d8a0c1e11',
    consentReceiptId: 'WR-0123456789ABCDEFGHJKMNPQRS',
    basics: { age: 34, gender: 'Male', heightCm: 172, weightKg: 74 },
    diet: 'Non-vegetarian',
    answers: {},
    report,
    setConsentReceiptId: vi.fn(), setBasics: vi.fn(), setDiet: vi.fn(), setAnswers: vi.fn(), otherText: {}, setOtherText: vi.fn(), reset: vi.fn(), setReport: vi.fn(),
  };
  fetchMock.mockReset().mockImplementation(() => ok(config));
  vi.stubGlobal('fetch', fetchMock);
  vi.mocked(buildPlanBlob).mockReset().mockResolvedValue(new Blob(['%PDF'.padEnd(4096, ' ')], { type: 'application/pdf' }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.mocked(go).mockClear(); vi.mocked(track).mockClear(); });

const saveButton = () => screen.getByRole('button', { name: /Download PDF|Preparing|Saving/ });
const ready = () => waitFor(() => expect(screen.getByRole('button', { name: 'Download PDF' }).hasAttribute('disabled')).toBe(false));

describe('Download', () => {
  it('disables Save while the builder and config load', () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    render(<Download />);
    expect(saveButton().textContent).toContain('Preparing…');
    expect(saveButton().hasAttribute('disabled')).toBe(true);
  });

  it('shows the receipt, withdrawal email, 24h/72h text and a labelled preview when ready', async () => {
    render(<Download />);
    await ready();
    expect(screen.getByText('WR-0123456789ABCDEFGHJKMNPQRS')).toBeTruthy();
    expect(screen.getByText('privacy@example.org')).toBeTruthy();
    expect(screen.getByText(/24 hours.*72 hours/)).toBeTruthy();
    expect(screen.getByText('gut-wellness-plan-2026-12-30.pdf')).toBeTruthy();
    const preview = screen.getByRole('region', { name: 'Report in the PDF' });
    expect(document.getElementById(preview.getAttribute('aria-describedby')!)?.textContent).toMatch(/non-vegetarian 7-day diet plan, /);
    expect(screen.getByText(report.disclaimer)).toBeTruthy();
    expect(screen.getByText(report.consultText!)).toBeTruthy();
    expect(screen.getAllByText('Non-vegetarian')).toHaveLength(1);
  });

  // AI-Pilot [AAP-853]: preview groups all 7 days, also at the maximum plan length
  it('previews all 7 days with their meals, including a maximum-length plan', async () => {
    session.current = { ...session.current, report: { ...report, dietPlan: { label: 'Max plan', days: maxWeek() } } };
    render(<Download />);
    await ready();
    const preview = screen.getByRole('region', { name: 'Report in the PDF' });
    const days = within(preview).getAllByRole('heading', { level: 3 }).map(h => h.textContent).filter(t => t!.startsWith('Day '));
    expect(days).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7']);
    expect(within(preview).getByText(maxWeek()[6].meals[3].items.join(', '))).toBeTruthy();
    expect(within(preview).getAllByText('Non-vegetarian')).toHaveLength(1);
    expect(document.getElementById(preview.getAttribute('aria-describedby')!)?.textContent).toMatch(/7-day diet plan/);
  });

  // AI-Pilot [AAP-852]: preview mirrors the PDF's scores, concerns and lifestyle, and the summary counts them
  it('previews scores by topic, things to look at first and lifestyle in order, and summarises them', async () => {
    render(<Download />);
    await ready();
    const preview = screen.getByRole('region', { name: 'Report in the PDF' });
    const t = preview.textContent!;
    // AI-Pilot [AAP-854]: PDF order: doctor block, scores, concerns, diet plan, lifestyle, disclaimer
    const at = [report.consultText!, 'Scores by topic', 'Meal timings', 'Worth attention', 'Hydration', 'Some concern', 'Sleep', 'No concern',
      'Things to look at first', ...report.concerns, 'Diet plan', 'Day 1', 'Day 7', 'Lifestyle', ...report.lifestyle, report.disclaimer].map(x => t.indexOf(x));
    at.forEach(i => expect(i).toBeGreaterThan(-1));
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    for (const h of ['Scores by topic', 'Things to look at first', 'Lifestyle']) expect(screen.getByRole('heading', { level: 3, name: h })).toBeTruthy();
    expect(document.getElementById(preview.getAttribute('aria-describedby')!)?.textContent).toBe(
      'Preview of your PDF: non-vegetarian 7-day diet plan, 3 topic scores, 2 things to look at first, 2 lifestyle tips, with safety notes and the disclaimer.');
  });

  it('omits empty score, concern and lifestyle sections from the preview', async () => {
    session.current = { ...session.current, report: { ...report, scores: {}, concerns: [], lifestyle: [] } };
    render(<Download />);
    await ready();
    // AI-Pilot [AAP-853]: only the day headings remain
    expect(screen.getAllByRole('heading', { level: 3 }).every(h => /^Day \d$/.test(h.textContent!))).toBe(true);
  });

  it('builds locally, saves, tracks once and makes no request beyond config', async () => {
    render(<Download />);
    await ready();
    fireEvent.click(saveButton());
    fireEvent.click(saveButton());
    await screen.findByRole('heading', { level: 1, name: 'Report saved' });
    expect(buildPlanBlob).toHaveBeenCalledTimes(1);
    expect(buildPlanBlob).toHaveBeenCalledWith({ report, receiptId: 'WR-0123456789ABCDEFGHJKMNPQRS', synthetic: false, privacyEmail: 'privacy@example.org' });
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('pdf_downloaded');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/config');
    expect(screen.getByText('Saved to your device')).toBeTruthy();
    expect(screen.getByText(/gut-wellness-plan-2026-12-30\.pdf, 4 KB/)).toBeTruthy();
  });

  it('shows an alert when the build fails, and Retry recovers without refetching config', async () => {
    vi.mocked(buildPlanBlob).mockRejectedValueOnce(new Error('boom'));
    render(<Download />);
    await ready();
    fireEvent.click(saveButton());
    expect((await screen.findByRole('alert')).textContent).toContain("We couldn't prepare your PDF. Nothing was uploaded.");
    expect(track).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await ready();
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(saveButton());
    await screen.findByText('Saved to your device');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows an alert when config fails, and Retry loads it', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('offline')));
    render(<Download />);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await ready();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('redirects to welcome and renders nothing without a report', () => {
    session.current = { ...session.current, report: null };
    const { container } = render(<Download />);
    expect(go).toHaveBeenCalledWith('welcome');
    expect(container.innerHTML).toBe('');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the synthetic line when there is no receipt, and drops the email line without an email', async () => {
    session.current = { ...session.current, consentReceiptId: undefined };
    fetchMock.mockImplementation(() => ok({ ...config, synthetic: true, privacyContactEmail: null }));
    render(<Download />);
    await ready();
    expect(screen.getByText('Synthetic session — no receipt')).toBeTruthy();
    expect(screen.queryByText(/with only this receipt ID/)).toBeNull();
    expect(screen.getByText(/24 hours.*72 hours/)).toBeTruthy();
  });

  it('links to feedback', async () => {
    render(<Download />);
    fireEvent.click(screen.getByRole('button', { name: 'Share anonymous feedback' }));
    expect(go).toHaveBeenCalledWith('feedback');
    expect(session.current.reset).not.toHaveBeenCalled();
  });

  // AI-Pilot [AAP-844]: Finish resets the session before going to welcome
  it('clears the session on Finish, then goes to welcome', async () => {
    render(<Download />);
    fireEvent.click(screen.getByRole('button', { name: 'Finish and clear session' }));
    expect(session.current.reset).toHaveBeenCalledTimes(1);
    expect(vi.mocked(session.current.reset).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(go).mock.invocationCallOrder[0]);
    expect(go).toHaveBeenCalledWith('welcome');
  });
});
