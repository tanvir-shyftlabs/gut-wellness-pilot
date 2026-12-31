// @vitest-environment node
// AI-Pilot [AAP-841]: PDF tree carries receipt, withdrawal steps, plan label, disclaimer; file name is date-only
import { isValidElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { ReportResponse } from './report';
import { PlanDocument, buildPlanBlob, pdfFileName, type PlanPdfData } from './pdf';

const report: ReportResponse = {
  contentVersion: '0.1.0',
  scores: { meals: 3, sleep: 0, hydration: 1 },
  redFlags: [{ id: 'blood-in-stool', text: 'Please see a doctor soon.' }],
  consultText: 'Talk to a doctor about these symptoms.',
  concerns: ['Late dinners slow digestion', 'Low water intake'],
  dietPlan: {
    label: 'Light non-vegetarian plan',
    meals: [
      { name: 'Breakfast', items: ['Poha', 'Curd'], nonVeg: false },
      { name: 'Dinner', items: ['Grilled fish', 'Rice'], nonVeg: true },
    ],
  },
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
    order(['Diet plan', 'Scores by topic', 'Meal timings: Worth attention', 'Hydration: Some concern', 'Sleep: No concern',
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
      dietPlan: { label: 'Max plan', meals: Array.from({ length: 6 }, (_, i) => ({ name: `Meal ${i}`, items: Array.from({ length: 8 }, () => long('food ', 16)), nonVeg: i % 2 === 0 })) },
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
