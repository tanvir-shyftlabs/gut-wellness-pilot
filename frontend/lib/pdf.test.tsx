// @vitest-environment node
// AI-Pilot [AAP-841]: PDF tree carries receipt, withdrawal steps, plan label, disclaimer; file name is date-only
import { isValidElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { ReportResponse } from './report';
import { PlanDocument, buildPlanBlob, pairs, pdfFileName, s as styles, type PlanPdfData } from './pdf';
import { concernLevel } from './scoreLabels';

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
  // AI-Pilot [AAP-854]: expand plain function components such as the list cards
  if (isValidElement<{ children?: ReactNode }>(node)) return typeof node.type === 'function' ? strings((node.type as (p: object) => ReactNode)(node.props)) : strings(node.props.children);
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
    for (const s of [report.dietPlan.label, 'Grilled fish', 'Non-veg', report.redFlags[0].text, report.consultText!, report.disclaimer]) {
      expect(t).toContain(s);
    }
    expect(t.match(/^Non-veg$/gm)).toHaveLength(1);
    expect(t).toContain('Non-veg = contains meat, fish or egg');
  });

  // AI-Pilot [AAP-854]: element walker for structure checks
  const collect = (doc: ReactNode) => {
    const els: { type: unknown; props: Record<string, unknown> }[] = [];
    const walk = (node: ReactNode) => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!isValidElement<Record<string, unknown>>(node)) return;
      if (typeof node.type === 'function') return walk((node.type as (p: object) => ReactNode)(node.props));
      els.push(node as never);
      walk(node.props.children as ReactNode);
    };
    walk(doc);
    return els;
  };

  // AI-Pilot [AAP-854]: all 28 meals under the right day and meal; 7 unsplittable day rows
  it('shows all 28 meals under the right day and meal, in 7 unsplittable rows', () => {
    const doc = PlanDocument({ ...base, report: { ...report, dietPlan: { label: 'Max plan', days: maxWeek() } } });
    const els = collect(doc);
    const rows = els.filter(e => strings(e.props.children as ReactNode).some(x => /^Day \d$/.test(x)) && e.props.wrap === false);
    expect(rows).toHaveLength(7);
    maxWeek().forEach((d, i) => {
      const cells = (rows[i].props.children as ReactNode[]).slice(1).flat() as ReactNode[];
      expect(strings(rows[i].props.children as ReactNode)[0]).toBe(`Day ${d.day}`);
      expect(cells).toHaveLength(4);
      d.meals.forEach((m, k) => expect(strings(cells[k]).filter(x => x !== 'Non-veg')).toEqual(m.items));
    });
    expect(MEALS).toEqual(['Breakfast', 'Lunch', 'Evening snack', 'Dinner']);
    expect(text(base)).toMatch(/Breakfast\nLunch\nEvening snack\nDinner/);
  });

  it('has no Non-veg badge for a vegetarian plan', () => {
    const veg = week().map(d => ({ ...d, meals: d.meals.map(m => ({ ...m, nonVeg: false })) }));
    expect(text({ ...base, report: { ...report, dietPlan: { label: 'Veg', days: veg } } }).match(/^Non-veg$/gm)).toBeNull();
  });

  it('shows each topic with its concern level text', () => {
    const t = text(base);
    for (const [id, label] of [['meals', 'Meal timings'], ['hydration', 'Hydration'], ['sleep', 'Sleep']] as const) {
      const at = t.indexOf(label);
      expect(at).toBeGreaterThan(-1);
      expect(t.slice(at).split('\n')[1]).toBe(concernLevel(report.scores[id]!));
    }
  });

  it('has a fixed footer with a Page X of Y render function', () => {
    const f = collect(PlanDocument(base)).find(e => typeof e.props.render === 'function')!;
    expect(f.props.fixed).toBe(true);
    expect((f.props.render as (a: object) => string)({ pageNumber: 2, totalPages: 3 })).toBe('Page 2 of 3');
  });

  it('uses no font size below 9 and every text/background pair has contrast of at least 4.5', () => {
    for (const st of Object.values(styles) as { fontSize?: number }[]) if (st.fontSize !== undefined) expect(st.fontSize).toBeGreaterThanOrEqual(9);
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    for (const [fg, bg] of pairs) expect(ratio(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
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
    order(['Your gut wellness plan', 'When to see a doctor', 'Scores by topic', 'Things to look at first', ...report.concerns, 'Diet plan', 'Day 1', 'Day 7',
      'Lifestyle', ...report.lifestyle, 'Wellness guidance, not medical advice']);
    const noDoc = text({ ...base, report: { ...report, redFlags: [], consultText: undefined } });
    expect(noDoc).not.toContain('When to see a doctor');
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
