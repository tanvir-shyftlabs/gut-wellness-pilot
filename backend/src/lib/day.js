// AI-Pilot [AAP-819]: YYYY-MM-DD day key in Asia/Kolkata
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const DAY_MS = 24 * 60 * 60 * 1000;

function dayKey(date = new Date()) {
  return fmt.format(date);
}

// AI-Pilot [AAP-834]: end of the IST day plus one day (IST has no DST)
function expireAtFor(now = new Date()) {
  return new Date(new Date(`${dayKey(now)}T00:00:00+05:30`).getTime() + 2 * DAY_MS);
}

module.exports = { dayKey, expireAtFor };
