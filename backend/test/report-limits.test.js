// AI-Pilot [AAP-834]: report caps against the Firestore emulator (skipped without it); duration and expiry are pure
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { durationField } = require('../src/lib/report-limits');
const { dayKey, expireAtFor } = require('../src/lib/day');

const skip = !process.env.FIRESTORE_EMULATOR_HOST && 'FIRESTORE_EMULATOR_HOST not set';
if (!skip) process.env.GCP_PROJECT = 'demo-gut-wellness';

// a random far-future IST day, so global-{day} docs never collide with other tests or runs
function randomDay() {
  const year = 3000 + crypto.randomInt(6000);
  return `${year}-0${1 + crypto.randomInt(9)}-1${crypto.randomInt(9)}`;
}
const at = (day, time) => new Date(`${day}T${time}:00+05:30`);
const config = (daily, session) => ({ REPORT_DAILY_CAP: daily, REPORT_SESSION_CAP: session });

test('durationField bucket boundaries', () => {
  assert.strictEqual(durationField(0), 'dur_lt5s');
  assert.strictEqual(durationField(4999), 'dur_lt5s');
  assert.strictEqual(durationField(5000), 'dur_5_10s');
  assert.strictEqual(durationField(9999), 'dur_5_10s');
  assert.strictEqual(durationField(10000), 'dur_10_20s');
  assert.strictEqual(durationField(20000), 'dur_20_40s');
  assert.strictEqual(durationField(39999), 'dur_20_40s');
  assert.strictEqual(durationField(40000), 'dur_gt40s');
});

test('expireAtFor is the end of the IST day plus one day', () => {
  // 23:59 and 00:00 IST either side of midnight
  assert.strictEqual(expireAtFor(new Date('2026-12-29T18:29:00Z')).toISOString(), '2026-12-30T18:30:00.000Z');
  assert.strictEqual(expireAtFor(new Date('2026-12-29T18:30:00Z')).toISOString(), '2026-12-31T18:30:00.000Z');
  assert.strictEqual(expireAtFor(new Date('2026-12-29T18:31:00Z')).toISOString(), '2026-12-31T18:30:00.000Z');
});

test('global cap 100 allows 100 and denies the 101st with scope global', { skip }, async () => {
  const { reserveReportSlot } = require('../src/lib/report-limits');
  const now = at(randomDay(), '12:00');
  for (let i = 0; i < 100; i++) assert.deepStrictEqual(await reserveReportSlot(config(100, 5), crypto.randomUUID(), now), { allowed: true });
  assert.deepStrictEqual(await reserveReportSlot(config(100, 5), crypto.randomUUID(), now), { allowed: false, scope: 'global' });
});

test('session cap 5 denies the 6th from one session with scope session', { skip }, async () => {
  const { reserveReportSlot } = require('../src/lib/report-limits');
  const now = at(randomDay(), '12:00');
  const session = crypto.randomUUID();
  for (let i = 0; i < 5; i++) assert.deepStrictEqual(await reserveReportSlot(config(100, 5), session, now), { allowed: true });
  assert.deepStrictEqual(await reserveReportSlot(config(100, 5), session, now), { allowed: false, scope: 'session' });
  assert.deepStrictEqual(await reserveReportSlot(config(100, 5), crypto.randomUUID(), now), { allowed: true });
});

test('30 concurrent reservations with cap 10 allow exactly 10', { skip }, async () => {
  const { reserveReportSlot } = require('../src/lib/report-limits');
  const now = at(randomDay(), '12:00');
  const results = await Promise.all(Array.from({ length: 30 }, () => reserveReportSlot(config(10, 5), crypto.randomUUID(), now)));
  assert.strictEqual(results.filter((r) => r.allowed).length, 10);
  assert.ok(results.filter((r) => !r.allowed).every((r) => r.scope === 'global'));
});

test('IST midnight rollover uses fresh docs with expireAt = IST midnight + 1 day', { skip }, async () => {
  const { reserveReportSlot } = require('../src/lib/report-limits');
  const db = require('../src/lib/firestore').getFirestore();
  const day = randomDay();
  const late = at(day, '23:59');
  const next = new Date(late.getTime() + 2 * 60 * 1000);
  const nextDay = dayKey(next);
  assert.notStrictEqual(nextDay, day);
  const session = crypto.randomUUID();
  assert.deepStrictEqual(await reserveReportSlot(config(1, 1), session, late), { allowed: true });
  assert.deepStrictEqual(await reserveReportSlot(config(1, 1), session, late), { allowed: false, scope: 'session' });
  assert.deepStrictEqual(await reserveReportSlot(config(1, 1), session, next), { allowed: true });

  const lateGlobal = (await db.collection('rate_limits').doc(`global-${day}`).get()).data();
  const nextGlobal = (await db.collection('rate_limits').doc(`global-${nextDay}`).get()).data();
  assert.strictEqual(lateGlobal.count, 1);
  assert.strictEqual(nextGlobal.count, 1);
  assert.strictEqual(lateGlobal.expireAt.toDate().getTime(), at(nextDay, '00:00').getTime() + 24 * 60 * 60 * 1000);
  const nextSession = (await db.collection('rate_limits').doc(`session-${session}-${nextDay}`).get()).data();
  assert.strictEqual(nextSession.expireAt.toDate().getTime(), at(nextDay, '00:00').getTime() + 2 * 24 * 60 * 60 * 1000);
});

test.after(async () => {
  if (!skip) await require('../src/lib/firestore').getFirestore().terminate();
});
