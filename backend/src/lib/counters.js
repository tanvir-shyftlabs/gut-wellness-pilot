const { getFirestore } = require('./firestore');
const { dayKey } = require('./day');

// AI-Pilot [AAP-819]: integer fields of the daily_metrics/{YYYY-MM-DD} contract
const DAILY_FIELDS = [
  'started', 'consented', 'completed', 'pdf_downloaded', 'client_error', 'reports_ok', 'reports_failed',
  'cap_hits_global', 'cap_hits_session', 'cap_hits_ip',
  'dur_lt5s', 'dur_5_10s', 'dur_10_20s', 'dur_20_40s', 'dur_gt40s',
];

// AI-Pilot [AAP-819, AAP-836]: transactional capped counter on rate_limits/{docId}; a burst on one doc
// aborts contended transactions with ABORTED, which Firestore retries, so allow more than the default 5 tries
async function incrementCapped(docId, cap, expireAt) {
  const db = getFirestore();
  const ref = db.collection('rate_limits').doc(docId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const count = (snap.exists && snap.get('count')) || 0;
    if (count >= cap) return { allowed: false, count };
    tx.set(ref, { count: count + 1, expireAt });
    return { allowed: true, count: count + 1 };
  }, { maxAttempts: 15 });
}

// AI-Pilot [AAP-819]: atomic increment of an allowlisted daily metric
async function incrementDaily(field, by = 1) {
  if (!DAILY_FIELDS.includes(field)) throw Object.assign(new Error('Unknown daily metric'), { code: 'invalid_field' });
  if (!Number.isInteger(by)) throw Object.assign(new Error('Increment must be an integer'), { code: 'invalid_increment' });
  const { FieldValue } = require('@google-cloud/firestore');
  await getFirestore().collection('daily_metrics').doc(dayKey()).set({ [field]: FieldValue.increment(by) }, { merge: true });
}

module.exports = { incrementCapped, incrementDaily, DAILY_FIELDS };
