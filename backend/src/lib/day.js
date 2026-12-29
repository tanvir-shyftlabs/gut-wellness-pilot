// AI-Pilot [AAP-819]: YYYY-MM-DD day key in Asia/Kolkata
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });

function dayKey(date = new Date()) {
  return fmt.format(date);
}

module.exports = { dayKey };
