import { Document, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';
import type { ReportResponse } from './report';
import { scoredTopics } from './scoreLabels';

// AI-Pilot [AAP-841]: client-only PDF of the plan, receipt ID and withdrawal steps; load with import('@/lib/pdf')
export type PlanPdfData = { report: ReportResponse; receiptId: string | null; synthetic: boolean; privacyEmail: string | null };

const SYNTHETIC_RECEIPT = 'Synthetic session — no receipt';
const WITHDRAW_TIMING = 'We acknowledge within 24 hours and complete within 72 hours.';
const withdrawEmail = (email: string) => `Email ${email} with only this receipt ID to withdraw your consent.`;
const receiptLine = (receiptId: string | null, synthetic: boolean) => receiptId ?? (synthetic ? SYNTHETIC_RECEIPT : '');

// AI-Pilot [AAP-841]: literal colours; the PDF renderer cannot read the CSS theme tokens
const ink = '#2a1520';
const muted = '#6b5560';
const red = '#b91c1c';

// Built-in Helvetica only, so no font is fetched.
const s = StyleSheet.create({
  page: { paddingTop: 40, paddingHorizontal: 40, paddingBottom: 96, fontFamily: 'Helvetica', fontSize: 11, color: ink },
  h1: { fontFamily: 'Helvetica-Bold', fontSize: 20, marginBottom: 6 },
  h2: { fontFamily: 'Helvetica-Bold', fontSize: 13, marginTop: 16, marginBottom: 6 },
  item: { marginBottom: 4 },
  label: { color: muted, marginBottom: 8 },
  // AI-Pilot [AAP-853]: bold day heading above each day's meals
  dayHead: { fontFamily: 'Helvetica-Bold', marginTop: 10, marginBottom: 4 },
  meal: { marginBottom: 8 },
  mealHead: { flexDirection: 'row', alignItems: 'center' },
  mealName: { fontFamily: 'Helvetica-Bold' },
  nonVeg: { flexDirection: 'row', alignItems: 'center', marginLeft: 8, color: red, fontSize: 9 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: red, marginRight: 3 },
  items: { color: muted },
  flag: { color: red, marginBottom: 4 },
  body: { marginBottom: 4 },
  footer: { position: 'absolute', left: 40, right: 40, bottom: 28, borderTopWidth: 1, borderTopColor: muted, paddingTop: 6, fontSize: 9, color: muted },
});

// AI-Pilot [AAP-841]: primitives only, so the element tree can be inspected without rendering
export function PlanDocument({ report, receiptId, synthetic, privacyEmail }: PlanPdfData) {
  const scores = scoredTopics(report.scores);
  return (
    <Document title="Gut wellness plan" author="Gut wellness pilot">
      <Page size="A4" style={s.page}>
        <Text style={s.h1}>Your gut wellness plan</Text>
        <Text style={s.label}>{report.dietPlan.label}</Text>
        <Text style={s.h2}>Diet plan</Text>
        {/* AI-Pilot [AAP-853]: day heading kept with its first meal; meals never split */}
        {report.dietPlan.days.map(d => (
          <View key={d.day}>
            <Text style={s.dayHead} minPresenceAhead={60}>{`Day ${d.day}`}</Text>
            {d.meals.map((m, i) => (
              <View key={i} style={s.meal} wrap={false}>
                <View style={s.mealHead}>
                  <Text style={s.mealName}>{m.name}</Text>
                  {m.nonVeg && (
                    <View style={s.nonVeg}>
                      <View style={s.dot} />
                      <Text>Non-vegetarian</Text>
                    </View>
                  )}
                </View>
                <Text style={s.items}>{m.items.join(', ')}</Text>
              </View>
            ))}
          </View>
        ))}
        {/* AI-Pilot [AAP-852]: scores as text labels, concerns and lifestyle in order; long items may split across pages */}
        {scores.length > 0 && <Text style={s.h2} minPresenceAhead={40}>Scores by topic</Text>}
        {scores.map(t => <Text key={t.id} style={s.item}>{`${t.label}: ${t.level}`}</Text>)}
        {report.concerns.length > 0 && <Text style={s.h2} minPresenceAhead={40}>Things to look at first</Text>}
        {report.concerns.map((c, i) => <Text key={i} style={s.item}>{c}</Text>)}
        {report.lifestyle.length > 0 && <Text style={s.h2} minPresenceAhead={40}>Lifestyle</Text>}
        {report.lifestyle.map((l, i) => <Text key={i} style={s.item}>{l}</Text>)}
        {(report.redFlags.length > 0 || report.consultText) && <Text style={s.h2}>When to see a doctor</Text>}
        {report.redFlags.map(f => <Text key={f.id} style={s.flag}>{f.text}</Text>)}
        {report.consultText && <Text style={s.body}>{report.consultText}</Text>}
        <Text style={s.h2}>Wellness guidance, not medical advice</Text>
        <Text style={s.body}>{report.disclaimer}</Text>
        <View style={s.footer} fixed>
          <Text>{`Consent receipt: ${receiptLine(receiptId, synthetic)}`}</Text>
          {privacyEmail && <Text>{withdrawEmail(privacyEmail)}</Text>}
          <Text>{WITHDRAW_TIMING}</Text>
        </View>
      </Page>
    </Document>
  );
}

export function buildPlanBlob(data: PlanPdfData): Promise<Blob> {
  return pdf(<PlanDocument {...data} />).toBlob();
}

// AI-Pilot [AAP-841]: local date only, no personal data in the name
export function pdfFileName(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `gut-wellness-plan-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.pdf`;
}
