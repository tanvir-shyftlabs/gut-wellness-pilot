const { getFirestore } = require('./firestore');
const { incrementCapped } = require('./counters');
const { dayKey, expireAtFor } = require('./day');

// AI-Pilot [AAP-834]: kill switch; only an explicit reportsEnabled === false disables
async function reportsEnabled() {
  const snap = await getFirestore().collection('config').doc('app').get();
  return !(snap.exists && snap.get('reportsEnabled') === false);
}

// AI-Pilot [AAP-834]: session slot first so a capped session cannot drain the global cap
async function reserveReportSlot(config, sessionId, now = new Date()) {
  const day = dayKey(now);
  const expireAt = expireAtFor(now);
  if (!(await incrementCapped(`session-${sessionId}-${day}`, config.REPORT_SESSION_CAP, expireAt)).allowed) {
    return { allowed: false, scope: 'session' };
  }
  if (!(await incrementCapped(`global-${day}`, config.REPORT_DAILY_CAP, expireAt)).allowed) {
    return { allowed: false, scope: 'global' };
  }
  return { allowed: true };
}

// AI-Pilot [AAP-834]: daily_metrics duration bucket for a report's elapsed ms
function durationField(ms) {
  if (ms < 5000) return 'dur_lt5s';
  if (ms < 10000) return 'dur_5_10s';
  if (ms < 20000) return 'dur_10_20s';
  if (ms < 40000) return 'dur_20_40s';
  return 'dur_gt40s';
}

module.exports = { reportsEnabled, reserveReportSlot, durationField };
