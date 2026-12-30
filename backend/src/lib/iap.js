const { OAuth2Client } = require('google-auth-library');

const ISSUER = 'https://cloud.google.com/iap';
const KEY_TTL_MS = 10 * 60 * 1000;
const defaultClient = new OAuth2Client();
const keyCache = new WeakMap();

function fail(status, code) {
  return Object.assign(new Error(code), { status, code });
}

// AI-Pilot [AAP-827]: fetch IAP public keys, cached briefly; failures are never cached
async function getKeys(client) {
  const hit = keyCache.get(client);
  if (hit && Date.now() - hit.at < KEY_TTL_MS) return hit.keys;
  const res = await client.getIapPublicKeys();
  keyCache.set(client, { keys: res.pubkeys, at: Date.now() });
  return res.pubkeys;
}

// AI-Pilot [AAP-827]: verify the IAP signed JWT; email comes only from the token, fails closed (401/503)
async function requireIap(req, client = defaultClient) {
  const audience = process.env.IAP_AUDIENCE;
  if (!audience) throw fail(503, 'not_configured');

  const token = req.headers && req.headers['x-goog-iap-jwt-assertion'];
  if (typeof token !== 'string' || !token) throw fail(401, 'unauthorized');

  try {
    const header = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString('utf8'));
    if (!header || header.alg !== 'ES256') throw fail(401, 'unauthorized');
    const keys = await getKeys(client);
    const ticket = await client.verifySignedJwtWithCertsAsync(token, keys, audience, [ISSUER]);
    const email = ticket.getPayload() && ticket.getPayload().email;
    if (typeof email !== 'string' || !email) throw fail(401, 'unauthorized');
    return { email };
  } catch {
    throw fail(401, 'unauthorized');
  }
}

module.exports = { requireIap };
