// AI-Pilot [AAP-819, AAP-849]: only these keys ever reach the logs
const ALLOWED = ['severity', 'route', 'method', 'status', 'durationMs', 'errorCode', 'operator', 'receiptId', 'outcome', 'model', 'reason'];

// AI-Pilot [AAP-819]: one JSON line to stdout, picking allowlisted keys only
function log(fields = {}) {
  const out = {};
  for (const key of ALLOWED) {
    if (Object.prototype.hasOwnProperty.call(fields, key) && fields[key] !== undefined) out[key] = fields[key];
  }
  process.stdout.write(JSON.stringify(out) + '\n');
}

module.exports = { log, ALLOWED };
