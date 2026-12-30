const { dayKey } = require('./day');
const { FEEDBACK_QUESTION_IDS } = require('./feedback-content');
const { launchGates } = require('./launch-gates');

const DAY_MS = 24 * 60 * 60 * 1000;
const SUPPRESS_BELOW = 5;
const DAY_FIELDS = [
  'started', 'consented', 'completed', 'pdf_downloaded', 'client_error', 'reports_ok', 'reports_failed',
  'cap_hits_global', 'cap_hits_session', 'cap_hits_ip',
];
const DURATION_BUCKETS = { lt5s: 'dur_lt5s', s5_10: 'dur_5_10s', s10_20: 'dur_10_20s', s20_40: 'dur_20_40s', gt40s: 'dur_gt40s' };

function int(v) {
  return Number.isInteger(v) && v > 0 ? v : 0;
}

// AI-Pilot [AAP-831]: last N IST day keys, ascending, oldest first
function dayKeys(days, now) {
  const keys = [];
  for (let i = days - 1; i >= 0; i--) keys.push(dayKey(new Date(now.getTime() - i * DAY_MS)));
  return keys;
}

// AI-Pilot [AAP-831]: pooled rating distributions; days under SUPPRESS_BELOW docs are dropped from every window
function ratingDistributions(docs) {
  const byDay = new Map();
  for (const d of docs) {
    const day = d.get('day');
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(d.get('ratings'));
  }
  const included = [...byDay.values()].filter((r) => r.length >= SUPPRESS_BELOW).flat();
  const ratings = {};
  for (const id of FEEDBACK_QUESTION_IDS) {
    if (included.length === 0) {
      ratings[id] = { suppressed: true };
      continue;
    }
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of included) {
      const v = r && r[id];
      if (Number.isInteger(v) && v >= 1 && v <= 5) distribution[v] += 1;
    }
    ratings[id] = { distribution };
  }
  return ratings;
}

// AI-Pilot [AAP-831]: read-only aggregate metrics for GET /api/study/metrics; never writes
async function buildMetrics(db, days, now = new Date()) {
  const keys = dayKeys(days, now);
  const col = db.collection('daily_metrics');
  const [snaps, accepted, withdrawn, feedback] = await Promise.all([
    db.getAll(...keys.map((k) => col.doc(k))),
    db.collection('consent_receipts').where('status', '==', 'accepted').count().get(),
    db.collection('consent_receipts').where('status', '==', 'withdrawn').count().get(),
    db.collection('feedback').where('day', '>=', keys[0]).where('day', '<=', keys[keys.length - 1]).select('day', 'ratings').get(),
  ]);

  const reportDurationBuckets = { lt5s: 0, s5_10: 0, s10_20: 0, s20_40: 0, gt40s: 0 };
  const dayRows = snaps.map((snap, i) => {
    const data = (snap.exists && snap.data()) || {};
    for (const [bucket, field] of Object.entries(DURATION_BUCKETS)) reportDurationBuckets[bucket] += int(data[field]);
    const row = { day: keys[i] };
    for (const f of DAY_FIELDS) row[f] = int(data[f]);
    return row;
  });
  const sum = (f) => dayRows.reduce((n, r) => n + r[f], 0);

  return {
    days: dayRows,
    completionRate: { numerator: sum('completed'), denominator: sum('consented') },
    reportDurationBuckets,
    errorRate: { numerator: sum('reports_failed'), denominator: sum('reports_ok') + sum('reports_failed') },
    consent: { accepted: accepted.data().count, withdrawn: withdrawn.data().count },
    ratings: ratingDistributions(feedback.docs),
    gates: launchGates.map(({ id, name, status, approver, approvedOn }) => ({ id, name, status, approver, approvedOn })),
  };
}

module.exports = { buildMetrics, SUPPRESS_BELOW };
