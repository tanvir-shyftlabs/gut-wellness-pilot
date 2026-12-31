// @vitest-environment node
// AI-Pilot [AAP-841]: PDF tree carries receipt, withdrawal steps, plan label, disclaimer; file name is date-only
import { isValidElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { ReportResponse } from './report';
import { PlanDocument, buildPlanBlob, pdfFileName, type PlanPdfData } from './pdf';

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
const base: PlanPdfData = { report, receiptId: 'WR-0123456789ABCDEFGHJKMNPQRS', synthetic: false, privacyEmail: 'privacy@example.org' };

function strings(node: ReactNode): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(strings);
  if (isValidElement<{ children?: ReactNode }>(node)) return strings(node.props.children);
  return [];
}
const text = (d: PlanPdfData) => strings(PlanDocument(d)).join('\n');

describe('PlanDocument', () => {
  it('contains the receipt ID, the privacy email and the 24 and 72 hour text', () => {
    const t = text(base);
    expect(t).toContain('WR-0123456789ABCDEFGHJKMNPQRS');
    expect(t).toContain('Email privacy@example.org with only this receipt ID');
    expect(t).toContain('24 hours');
    expect(t).toContain('72 hours');
  });

  it('contains the plan label, meals, non-veg text mark, red flags, consult text and disclaimer', () => {
    const t = text(base);
    for (const s of [report.dietPlan.label, 'Grilled fish, Rice', 'Non-vegetarian', report.redFlags[0].text, report.consultText!, report.disclaimer]) {
      expect(t).toContain(s);
    }
    expect(t.match(/Non-vegetarian$/gm)).toHaveLength(1);
  });

  // AI-Pilot [AAP-853]: 7 day headings kept with their meals, 28 unsplittable meals
  it('has 7 day headings with minPresenceAhead and 28 meals that never split', () => {
    const els: { type: unknown; props: Record<string, unknown> }[] = [];
    const walk = (node: ReactNode) => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!isValidElement<Record<string, unknown>>(node)) return;
      els.push(node as never);
      walk(node.props.children as ReactNode);
    };
    walk(PlanDocument({ ...base, report: { ...report, dietPlan: { label: 'Max plan', days: maxWeek() } } }));
    const heads = els.filter(e => typeof e.props.children === 'string' && /^Day \d$/.test(e.props.children));
    expect(heads.map(e => e.props.children)).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7']);
    heads.forEach(e => expect(e.props.minPresenceAhead).toBeGreaterThan(0));
    expect(els.filter(e => e.props.wrap === false)).toHaveLength(28);
    const t = text({ ...base, report: { ...report, dietPlan: { label: 'Max plan', days: maxWeek() } } });
    expect(t.match(/Non-vegetarian$/gm)).toHaveLength(1);
    expect(t).toContain(maxWeek()[6].meals[3].items.join(', '));
  });

  it('shows the synthetic line without a receipt, and drops the email line without an email', () => {
    const t = text({ ...base, receiptId: null, synthetic: true, privacyEmail: null });
    expect(t).toContain('Synthetic session — no receipt');
    expect(t).not.toContain('Email');
    expect(t).toContain('72 hours');
  });

  // AI-Pilot [AAP-852]: scores with text labels, concerns and lifestyle in order, before the safety section
  it('contains scores by topic, things to look at first and lifestyle, in order', () => {
    const t = text(base);
    const order = (xs: string[]) => {
      const at = xs.map(x => t.indexOf(x));
      at.forEach(i => expect(i).toBeGreaterThan(-1));
      expect([...at].sort((a, b) => a - b)).toEqual(at);
    };
    order(['Diet plan', 'Day 1', 'Day 7', 'Scores by topic', 'Meal timings: Worth attention', 'Hydration: Some concern', 'Sleep: No concern',
      'Things to look at first', ...report.concerns, 'Lifestyle', ...report.lifestyle, 'When to see a doctor']);
  });

  it('omits empty score, concern and lifestyle sections', () => {
    const t = text({ ...base, report: { ...report, scores: {}, concerns: [], lifestyle: [] } });
    for (const h of ['Scores by topic', 'Things to look at first', 'Lifestyle']) expect(t).not.toContain(h);
  });

  it('flows a maximum-length report onto more than one page', async () => {
    const long = (c: string, n: number) => c.repeat(n);
    const max: ReportResponse = {
      ...report,
      scores: { meals: 3, hydration: 1, sleep: 0, stress: 4, activity: 2, symptoms: 6 },
      concerns: Array.from({ length: 5 }, (_, i) => `${i} ${long('concern ', 25)}`.slice(0, 200)),
      lifestyle: Array.from({ length: 6 }, (_, i) => `${i} ${long('lifestyle ', 20)}`.slice(0, 200)),
      dietPlan: { label: 'Max plan', days: maxWeek() },
    };
    const blob = await buildPlanBlob({ ...base, report: max });
    expect(blob.type).toBe('application/pdf');
    const raw = Buffer.from(await blob.arrayBuffer()).toString('latin1');
    expect((raw.match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('builds a PDF blob with built-in fonts', async () => {
    const blob = await buildPlanBlob(base);
    expect(blob.size).toBeGreaterThan(1000);
    expect(blob.type).toBe('application/pdf');
  });
});

describe('pdfFileName', () => {
  it('uses the local date only', () => {
    expect(pdfFileName(new Date(2026, 11, 30))).toBe('gut-wellness-plan-2026-12-30.pdf');
    expect(pdfFileName(new Date(2027, 0, 5))).toBe('gut-wellness-plan-2027-01-05.pdf');
  });
});
