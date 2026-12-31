import { Document, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';
import type { ReportResponse } from './report';
import { scoredTopics } from './scoreLabels';

// AI-Pilot [AAP-841]: client-only PDF of the plan, receipt ID and withdrawal steps; load with import('@/lib/pdf')
export type PlanPdfData = { report: ReportResponse; receiptId: string | null; synthetic: boolean; privacyEmail: string | null };

const SYNTHETIC_RECEIPT = 'Synthetic session — no receipt';
const WITHDRAW_TIMING = 'We acknowledge within 24 hours and complete within 72 hours.';
const withdrawEmail = (email: string) => `Email ${email} with only this receipt ID to withdraw your consent.`;
const receiptLine = (receiptId: string | null, synthetic: boolean) => receiptId ?? (synthetic ? SYNTHETIC_RECEIPT : '');

// AI-Pilot [AAP-854]: literals: PDF renderer cannot read CSS vars; values from the light block of app/theme.css
// Contrast (text on fill): ink/bg 15.6, ink/white 16.5, muted/bg 5.6, muted/mutedFill 5.1, white/primary 5.0,
// rose/bg 6.7, ok 7.1, warn 6.4, bad 6.8 (badge tints); the test recomputes every pair in `pairs`.
export const palette = {
  bg: '#fdf6f0', ink: '#2a1520', border: '#ecd8d1', fill: '#f6e9e4', primary: '#b45309', accent: '#9f1239', muted: '#6b5560', white: '#ffffff',
  okText: '#166534', okFill: '#dcfce7', warnText: '#92400e', warnFill: '#fef3c7', badText: '#991b1b', badFill: '#fee2e2',
};
const c = palette;
export const pairs: [string, string][] = [
  [c.ink, c.bg], [c.ink, c.white], [c.ink, c.fill], [c.muted, c.bg], [c.muted, c.fill], [c.muted, c.white], [c.white, c.primary], [c.accent, c.bg],
  [c.okText, c.okFill], [c.warnText, c.warnFill], [c.badText, c.badFill], [c.badText, c.white], [c.badText, c.bg],
];

const RADIUS = 6;
const GAP = 14;
const PAD = 8;

// Built-in Helvetica only, so no font is fetched.
export const s = StyleSheet.create({
  page: { paddingTop: 36, paddingHorizontal: 36, paddingBottom: 104, fontFamily: 'Helvetica', fontSize: 10.5, color: c.ink, backgroundColor: c.bg },
  band: { backgroundColor: c.primary, borderRadius: RADIUS, padding: 14, marginBottom: GAP },
  h1: { fontFamily: 'Helvetica-Bold', fontSize: 22, color: c.white, marginBottom: 4 },
  label: { fontSize: 10.5, color: c.white },
  h2: { fontFamily: 'Helvetica-Bold', fontSize: 14, color: c.accent, marginTop: GAP, marginBottom: 6 },
  card: { borderWidth: 1, borderColor: c.border, borderRadius: RADIUS, backgroundColor: c.white, padding: PAD + 2 },
  doctor: { borderWidth: 1, borderColor: c.badText, borderRadius: RADIUS, backgroundColor: c.badFill, padding: PAD + 2, marginBottom: GAP },
  doctorH: { fontFamily: 'Helvetica-Bold', fontSize: 14, color: c.badText, marginBottom: 6 },
  doctorText: { color: c.badText, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 4 },
  bullet: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: c.accent, marginTop: 5, marginRight: PAD },
  flagBullet: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: c.badText, marginTop: 5, marginRight: PAD },
  num: { width: 18, fontFamily: 'Helvetica-Bold', color: c.accent },
  grow: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 },
  cell: { width: '50%', paddingHorizontal: 3, marginBottom: 6 },
  score: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: c.border, borderRadius: RADIUS, backgroundColor: c.white, padding: PAD },
  scoreName: { flex: 1, marginRight: 6 },
  badge: { fontSize: 9, fontFamily: 'Helvetica-Bold', borderRadius: RADIUS, paddingVertical: 2, paddingHorizontal: 6 },
  table: { borderWidth: 1, borderColor: c.border, borderRadius: RADIUS },
  tr: { flexDirection: 'row', alignItems: 'stretch' },
  th: { backgroundColor: c.primary, borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS },
  thText: { fontFamily: 'Helvetica-Bold', fontSize: 9, color: c.white },
  td: { fontSize: 9, padding: 5, flex: 1.6 },
  tdDay: { fontFamily: 'Helvetica-Bold', flex: 0.6 },
  item: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 2 },
  tinyDot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: c.muted, marginTop: 3.5, marginRight: 3 },
  itemText: { flex: 1, color: c.ink, wordBreak: 'break-word' },
  nonVeg: { flexDirection: 'row', alignItems: 'center', marginBottom: 3 },
  nonVegText: { fontSize: 9, fontFamily: 'Helvetica-Bold', color: c.badText },
  dot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: c.badText, marginRight: 3 },
  key: { fontSize: 9, color: c.muted, marginTop: 4 },
  note: { backgroundColor: c.fill, borderRadius: RADIUS, padding: PAD + 2, marginTop: GAP },
  noteH: { fontFamily: 'Helvetica-Bold', fontSize: 14, color: c.accent, marginBottom: 4 },
  noteText: { color: c.muted },
  footer: { position: 'absolute', left: 36, right: 36, bottom: 24, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 6, fontSize: 9, color: c.muted },
  pageNo: { textAlign: 'right', marginTop: 2 },
});

const badgeStyle = (level: string) =>
  level === 'No concern' ? { backgroundColor: c.okFill, color: c.okText } : level === 'Worth attention' ? { backgroundColor: c.badFill, color: c.badText } : { backgroundColor: c.warnFill, color: c.warnText };

// AI-Pilot [AAP-854]: no item alone on a page: each item is unsplittable and the last two stay together
function Items({ items, kind }: { items: string[]; kind: 'num' | 'dot' }) {
  const line = (t: string, i: number) => (
    <View key={i} style={s.row} wrap={false}>
      {kind === 'num' ? <Text style={s.num}>{`${i + 1}.`}</Text> : <View style={s.bullet} />}
      <Text style={s.grow}>{t}</Text>
    </View>
  );
  const head = items.slice(0, -2).map(line);
  return <View style={s.card}>{head}{items.length > 1 ? <View wrap={false}>{items.slice(-2).map((t, k) => line(t, items.length - 2 + k))}</View> : items.map(line)}</View>;
}

// AI-Pilot [AAP-854]: header band, doctor box, scores grid, cards, 7-day table, note and footer with page numbers
export function PlanDocument({ report, receiptId, synthetic, privacyEmail }: PlanPdfData) {
  const scores = scoredTopics(report.scores);
  return (
    <Document title="Gut wellness plan" author="Gut wellness pilot">
      <Page size="A4" style={s.page}>
        <View style={s.band} wrap={false}>
          <Text style={s.h1}>Your gut wellness plan</Text>
          <Text style={s.label}>{report.dietPlan.label}</Text>
        </View>
        {(report.redFlags.length > 0 || report.consultText) && (
          <View style={s.doctor} wrap={false}>
            <Text style={s.doctorH}>When to see a doctor</Text>
            {report.redFlags.map(f => (
              <View key={f.id} style={s.row}><View style={s.flagBullet} /><Text style={[s.doctorText, s.grow]}>{f.text}</Text></View>
            ))}
            {report.consultText && <Text style={s.doctorText}>{report.consultText}</Text>}
          </View>
        )}
        {scores.length > 0 && <Text style={s.h2} minPresenceAhead={70}>Scores by topic</Text>}
        {scores.length > 0 && (
          <View style={s.grid}>
            {scores.map(t => (
              <View key={t.id} style={s.cell} wrap={false}>
                <View style={s.score}>
                  <Text style={s.scoreName}>{t.label}</Text>
                  <Text style={[s.badge, badgeStyle(t.level)]}>{t.level}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
        {report.concerns.length > 0 && <Text style={s.h2} minPresenceAhead={80}>Things to look at first</Text>}
        {report.concerns.length > 0 && <Items items={report.concerns} kind="num" />}
        <Text style={s.h2} minPresenceAhead={90}>Diet plan</Text>
        <View style={s.table}>
          <View style={[s.tr, s.th]} fixed>
            {['Day', 'Breakfast', 'Lunch', 'Evening snack', 'Dinner'].map((h, i) => (
              <Text key={h} style={[s.td, s.thText, i === 0 ? s.tdDay : {}]}>{h}</Text>
            ))}
          </View>
          {report.dietPlan.days.map((d, di) => (
            <View key={d.day} style={[s.tr, { backgroundColor: di % 2 ? c.fill : c.white }]} wrap={false}>
              <Text style={[s.td, s.tdDay]}>{`Day ${d.day}`}</Text>
              {d.meals.map((m, i) => (
                <View key={i} style={s.td}>
                  {m.nonVeg && (
                    <View style={s.nonVeg}><View style={s.dot} /><Text style={s.nonVegText}>Non-veg</Text></View>
                  )}
                  {m.items.map((it, k) => (
                    <View key={k} style={s.item}><View style={s.tinyDot} /><Text style={s.itemText}>{it}</Text></View>
                  ))}
                </View>
              ))}
            </View>
          ))}
        </View>
        <Text style={s.key}>Non-veg = contains meat, fish or egg</Text>
        {report.lifestyle.length > 0 && <Text style={s.h2} minPresenceAhead={80}>Lifestyle</Text>}
        {report.lifestyle.length > 0 && <Items items={report.lifestyle} kind="dot" />}
        <View style={s.note} wrap={false}>
          <Text style={s.noteH}>Wellness guidance, not medical advice</Text>
          <Text style={s.noteText}>{report.disclaimer}</Text>
        </View>
        <View style={s.footer} fixed>
          <Text>{`Consent receipt: ${receiptLine(receiptId, synthetic)}`}</Text>
          {privacyEmail && <Text>{withdrawEmail(privacyEmail)}</Text>}
          <Text>{WITHDRAW_TIMING}</Text>
          <Text style={s.pageNo} fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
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
