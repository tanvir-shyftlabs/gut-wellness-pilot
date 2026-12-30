// AI-Pilot [AAP-831]: the study metrics route never writes to Firestore
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { buildMetrics } = require('../src/lib/aggregate');
const { handleStudyMetrics } = require('../src/api/study-metrics');
const { fakeFirestore } = require('./fake-firestore');

const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const COLLECTIONS = ['daily_metrics', 'feedback', 'consent_receipts', 'rate_limits'];
const NOW = new Date('2020-03-10T20:00:00Z');
const SEED = {
  daily_metrics: { '2020-03-11': { started: 3, consented: 2, completed: 1 } },
  feedback: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`f${i}`, { day: '2020-03-11', ratings: { ease: 4 } }])),
  consent_receipts: { c1: { status: 'accepted' } },
  rate_limits: { 'feedback-2020-03-11': { count: 6 } },
};

const fakeRes = () => ({ writeHead() {}, end() {} });
const okIap = async () => ({ email: 'op@example.com' });

test('source has no write calls', () => {
  for (const f of ['src/api/study-metrics.js', 'src/lib/aggregate.js']) {
    const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    for (const w of ['.set(', '.add(', '.update(', '.delete(', '.create(', 'runTransaction', 'batch(', 'bulkWriter', 'incrementDaily', 'incrementCapped']) {
      assert.ok(!src.includes(w), `${f} contains ${w}`);
    }
  }
});

test('fake: buildMetrics and the handler make no write call', async () => {
  const db = fakeFirestore(SEED);
  await buildMetrics(db, 90, NOW);
  await handleStudyMetrics({ method: 'GET', url: '/api/study/metrics?days=7', headers: {} }, fakeRes(), { iap: okIap, getDb: () => db });
  assert.deepStrictEqual(db.writes, []);
});

test('emulator: collections are unchanged after reads', { skip: !emulator && 'FIRESTORE_EMULATOR_HOST not set' }, async (t) => {
  const projectId = 'demo-aap831-nowrite';
  await fetch(`http://${emulator}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  const { Firestore } = require('@google-cloud/firestore');
  const db = new Firestore({ projectId });
  t.after(() => db.terminate());
  const batch = db.batch();
  for (const [c, docs] of Object.entries(SEED)) for (const [id, d] of Object.entries(docs)) batch.set(db.collection(c).doc(id), d);
  await batch.commit();

  const snapshot = async () => Object.fromEntries(await Promise.all(COLLECTIONS.map(async (c) => {
    const s = await db.collection(c).get();
    return [c, s.docs.map((d) => [d.id, d.data(), d.updateTime.toMillis()]).sort()];
  })));
  const before = await snapshot();
  await buildMetrics(db, 90, NOW);
  await handleStudyMetrics({ method: 'GET', url: '/api/study/metrics', headers: {} }, fakeRes(), { iap: okIap, getDb: () => db });
  assert.deepStrictEqual(await snapshot(), before);
});
