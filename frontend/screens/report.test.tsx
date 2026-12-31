// @vitest-environment happy-dom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { go } from '@/lib/router';
import { track } from '@/lib/track';
import type { Session } from '@/lib/session';
import type { ReportResponse } from '@/lib/report';
import { Report } from './report';

// AI-Pilot [AAP-836]: report success, non-veg text label, heading order, tracking and empty-session redirect
vi.mock('@/lib/router', () => ({ go: vi.fn() }));
vi.mock('@/lib/track', () => ({ track: vi.fn() }));
const session = vi.hoisted(() => ({ current: null as unknown as Session }));
vi.mock('@/lib/session', () => ({ useSession: () => session.current }));

beforeAll(() => {
  // happy-dom leaves cancelled WAAPI finished promises unhandled (browsers mark them handled); use motion's JS animations
  delete (Element.prototype as Partial<Element>).animate;
  window.matchMedia = ((query: string) => ({
    matches: query.includes('prefers-reduced-motion'), media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  // happy-dom has no IntersectionObserver; motion's whileInView needs one
  window.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } } as unknown as typeof IntersectionObserver;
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
  scores: { meals: 3, hydration: 0, sleep: 2, stress: 0, activity: 0, symptoms: 5 },
  redFlags: [{ id: 'blood-in-stool', text: 'Please see a doctor soon.' }],
  consultText: 'Talk to a doctor about these symptoms.',
  concerns: ['Late dinners slow digestion', 'Low water intake'],
  dietPlan: { label: 'Light non-vegetarian plan', days: week() },
  lifestyle: ['Walk for 10 minutes after meals'],
  disclaimer: 'This report cannot diagnose or treat anything.',
};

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
});
afterEach(() => { cleanup(); vi.mocked(go).mockClear(); vi.mocked(track).mockClear(); });

const tab = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('Report', () => {
  it('renders the heading, BMI, disclaimer, red flags, scores and concerns', () => {
    render(<Report />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your gut wellness report');
    expect(screen.getByText(/Your BMI of 25.0/)).toBeTruthy();
    expect(screen.getByText(report.disclaimer)).toBeTruthy();
    expect(screen.getByText('Please see a doctor soon.')).toBeTruthy();
    expect(screen.getByText('Meal timings')).toBeTruthy();
    expect(screen.getByText('Digestive symptoms')).toBeTruthy();
    expect(screen.getAllByText('Worth attention')).toHaveLength(2);
    for (const c of report.concerns) expect(screen.getByText(c)).toBeTruthy();
    expect(screen.queryByText(/Aarav/)).toBeNull();
  });

  // AI-Pilot [AAP-853]: all 7 days as h3 sections, each with its 4 meals as h4
  it('shows the plan label for the session diet, with all 7 days and their meals', () => {
    render(<Report />);
    tab('Diet plan');
    expect(screen.getAllByText('Non-vegetarian plan').length).toBeGreaterThan(0);
    expect(screen.getByText('Light non-vegetarian plan')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7']);
    const day7 = screen.getByRole('region', { name: 'Day 7' });
    expect(within(day7).getAllByRole('heading', { level: 4 }).map(h => h.textContent)).toEqual(MEALS);
    expect(within(day7).getByText('Lunch 7, Curd')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(28);
    expect(screen.getByText('Grilled fish, Rice')).toBeTruthy();
  });

  it('labels non-vegetarian meals with visible text, and veg meals carry no mark', () => {
    render(<Report />);
    tab('Diet plan');
    const labels = screen.getAllByText('Non-vegetarian');
    expect(labels).toHaveLength(1);
    const day3 = screen.getByRole('region', { name: 'Day 3' });
    const dinner = within(day3).getByRole('heading', { level: 4, name: 'Dinner' }).parentElement!;
    expect(within(dinner).getByText('Non-vegetarian')).toBeTruthy();
    const breakfast = within(day3).getByRole('heading', { level: 4, name: 'Breakfast' }).parentElement!;
    expect(within(breakfast).queryByText('Non-vegetarian')).toBeNull();
  });

  it('renders a maximum-length plan in full, with wrapping item text', () => {
    session.current = { ...session.current, report: { ...report, dietPlan: { label: 'Max plan', days: maxWeek() } } };
    render(<Report />);
    tab('Diet plan');
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(7);
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(28);
    const items = screen.getByText(maxWeek()[6].meals[0].items.join(', '));
    expect(items.className).toContain('break-words');
  });

  it('renders lifestyle advice and the consult text', () => {
    render(<Report />);
    tab('Lifestyle');
    expect(screen.getByText(report.lifestyle[0])).toBeTruthy();
    expect(screen.getByText(report.consultText!)).toBeTruthy();
  });

  it('omits red flags and consult text when the API leaves them out', () => {
    session.current = { ...session.current, report: { ...report, redFlags: [], consultText: undefined } };
    render(<Report />);
    expect(screen.queryByText('Please see a doctor soon.')).toBeNull();
    tab('Lifestyle');
    expect(screen.queryByText('When to see a doctor')).toBeNull();
  });

  it('keeps headings in order: one h1 and no skipped levels', () => {
    render(<Report />);
    for (const name of ['Overview', 'Diet plan', 'Lifestyle']) {
      tab(name);
      const levels = screen.getAllByRole('heading').map(h => Number(h.tagName[1]));
      expect(levels.filter(l => l === 1)).toHaveLength(1);
      levels.forEach((l, i) => i > 0 && expect(l - levels[i - 1]).toBeLessThanOrEqual(1));
    }
  });

  it('tracks completed once', () => {
    const { rerender } = render(<Report />);
    rerender(<Report />);
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('completed');
  });

  it('redirects to welcome and renders nothing when the session has no report', () => {
    session.current = { ...session.current, report: null };
    const { container } = render(<Report />);
    expect(go).toHaveBeenCalledWith('welcome');
    expect(container.innerHTML).toBe('');
    expect(track).not.toHaveBeenCalled();
  });
});
