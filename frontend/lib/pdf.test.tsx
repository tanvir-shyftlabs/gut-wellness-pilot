// @vitest-environment node
// AI-Pilot [AAP-841]: PDF tree carries receipt, withdrawal steps, plan label, disclaimer; file name is date-only
import { isValidElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { ReportResponse } from './report';
import { PlanDocument, buildPlanBlob, pdfFileName, type PlanPdfData } from './pdf';

const report: ReportResponse = {
  contentVersion: '0.1.0',
  scores: { meals: 3 },
  redFlags: [{ id: 'blood-in-stool', text: 'Please see a doctor soon.' }],
  consultText: 'Talk to a doctor about these symptoms.',
  concerns: ['Late dinners slow digestion'],
  dietPlan: {
    label: 'Light non-vegetarian plan',
    meals: [
      { name: 'Breakfast', items: ['Poha', 'Curd'], nonVeg: false },
      { name: 'Dinner', items: ['Grilled fish', 'Rice'], nonVeg: true },
    ],
  },
  lifestyle: ['Walk for 10 minutes after meals'],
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
