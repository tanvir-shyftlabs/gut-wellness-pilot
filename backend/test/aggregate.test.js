// AI-Pilot [AAP-831]: buildMetrics cases against the in-memory fake and, when set, the Firestore emulator
const test = require('node:test');
const assert = require('node:assert');
const { buildMetrics } = require('../src/lib/aggregate');
const { FEEDBACK_QUESTION_IDS } = require('../src/lib/feedback-content');
const { fakeFirestore } = require('./fake-firestore');

const emulator = process.env.FIRESTORE_EMULATOR_HOST;
// 20:00 UTC on 10 March is 01:30 IST on 11 March, so the window must end on 2020-03-11
const NOW = new Date('2020-03-10T20:00:00Z');

const fb = (day, n, rating) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${day}-${i}`, { day, contentVersion: 'x', ratings: { satisfaction: rating, ease: 2 } }]));
const SEED = {
  daily_metrics: {
    '2020-03-09': { started: 30, consented: 20, completed: 15, reports_ok: 9, reports_failed: 1, dur_lt5s: 4, dur_gt40s: 1, cap_hits_ip: 2 },
    '2020-03-11': { reports_ok: 0, reports_failed: 2, dur_5_10s: 3, dur_10_20s: 1, dur_20_40s: 2 },
  },
  feedback: { ...fb('2020-03-09', 5, 5), ...fb('2020-03-10', 4, 1), ...fb('2020-03-01', 6, 3) },
  consent_receipts: { a1: { status: 'accepted' }, a2: { status: 'accepted' }, a3: { status: 'accepted' }, w1: { status: 'withdrawn' } },
};

async function emulatorDb(projectId, seed) {
  await fetch(`http://${emulator}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  const { Firestore } = require('@google-cloud/firestore');
  const db = new Firestore({ projectId });
  const batch = db.batch();
  for (const [c, docs] of Object.entries(seed)) for (const [id, d] of Object.entries(docs)) batch.set(db.collection(c).doc(id), d);
  await batch.commit();
  return db;
}

const backends = [['fake', async (seed) => fakeFirestore(seed)]];
if (emulator) backends.push(['emulator', (seed) => emulatorDb('demo-aap831-aggregate', seed)]);

for (const [name, makeDb] of backends) {
  test(`${name}: aggregates the seeded window`, async (t) => {
    const db = await makeDb(SEED);
    if (db.terminate) t.after(() => db.terminate());
    const m = await buildMetrics(db, 3, NOW);

    assert.deepStrictEqual(m.days.map((d) => d.day), ['2020-03-09', '2020-03-10', '2020-03-11']);
    for (const d of m.days) {
      assert.deepStrictEqual(Object.keys(d), ['day', 'started', 'consented', 'completed', 'pdf_downloaded', 'client_error', 'reports_ok', 'reports_failed', 'cap_hits_global', 'cap_hits_session', 'cap_hits_ip']);
    }
    assert.deepStrictEqual(m.days[1], { day: '2020-03-10', started: 0, consented: 0, completed: 0, pdf_downloaded: 0, client_error: 0, reports_ok: 0, reports_failed: 0, cap_hits_global: 0, cap_hits_session: 0, cap_hits_ip: 0 });
    assert.strictEqual(m.days[0].cap_hits_ip, 2);

    assert.deepStrictEqual(m.completionRate, { numerator: 15, denominator: 20 });
    assert.deepStrictEqual(m.errorRate, { numerator: 3, denominator: 12 });
    assert.deepStrictEqual(m.reportDurationBuckets, { lt5s: 4, s5_10: 3, s10_20: 1, s20_40: 2, gt40s: 1 });
    assert.deepStrictEqual(m.consent, { accepted: 3, withdrawn: 1 });

    // 03-09 (5 docs) counts; 03-10 (4 docs) is suppressed; 03-01 is outside the window
    assert.deepStrictEqual(m.ratings.satisfaction, { distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 5 } });
    assert.deepStrictEqual(m.ratings.ease, { distribution: { 1: 0, 2: 5, 3: 0, 4: 0, 5: 0 } });
    assert.deepStrictEqual(m.ratings.relevance, { distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
    assert.deepStrictEqual(Object.keys(m.ratings), FEEDBACK_QUESTION_IDS);

    assert.ok(m.gates.length > 0);
    for (const g of m.gates) assert.deepStrictEqual(Object.keys(g), ['id', 'name', 'status', 'approver', 'approvedOn']);
  });

  test(`${name}: a day with 4 feedback docs is suppressed`, async (t) => {
    const db = await makeDb({ feedback: fb('2020-03-11', 4, 5) });
    if (db.terminate) t.after(() => db.terminate());
    const m = await buildMetrics(db, 1, NOW);
    for (const id of FEEDBACK_QUESTION_IDS) assert.deepStrictEqual(m.ratings[id], { suppressed: true });
  });

  test(`${name}: empty store is zero-filled with zero denominators`, async (t) => {
    const db = await makeDb({});
    if (db.terminate) t.after(() => db.terminate());
    const m = await buildMetrics(db, 30, NOW);
    assert.strictEqual(m.days.length, 30);
    assert.strictEqual(m.days[29].day, '2020-03-11');
    assert.strictEqual(m.days[0].day, '2020-02-11');
    assert.deepStrictEqual(m.completionRate, { numerator: 0, denominator: 0 });
    assert.deepStrictEqual(m.errorRate, { numerator: 0, denominator: 0 });
    assert.deepStrictEqual(m.consent, { accepted: 0, withdrawn: 0 });
  });
}
