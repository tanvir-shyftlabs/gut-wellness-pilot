const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { requireIap } = require('../src/lib/iap');

const AUD = '/projects/1/global/backendServices/2';
const ISS = 'https://cloud.google.com/iap';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

function keypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return { privateKey, pem: publicKey.export({ type: 'spki', format: 'pem' }) };
}
const good = keypair();

function sign(claims = {}, { key = good.privateKey, alg = 'ES256' } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { iss: ISS, aud: AUD, iat: now, exp: now + 300, email: 'op@example.com', ...claims };
  const input = `${b64({ alg, typ: 'JWT', kid: 'k1' })}.${b64(payload)}`;
  const sig = alg === 'ES256'
    ? crypto.sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' })
    : crypto.createHmac('sha256', 'secret').update(input).digest();
  return `${input}.${sig.toString('base64url')}`;
}

// each call gets a fresh client so the key cache never leaks between cases
const mkClient = () => {
  const { OAuth2Client } = require('google-auth-library');
  const c = new OAuth2Client();
  c.getIapPublicKeys = async () => ({ pubkeys: { k1: good.pem } });
  return c;
};
const reqWith = (token, extra = {}) => ({ headers: token === undefined ? {} : { 'x-goog-iap-jwt-assertion': token }, ...extra });

async function rejects(p, status, code) {
  await assert.rejects(p, (e) => e.status === status && e.code === code);
}

let saved;
beforeEach(() => { saved = process.env.IAP_AUDIENCE; process.env.IAP_AUDIENCE = AUD; });
afterEach(() => { if (saved === undefined) delete process.env.IAP_AUDIENCE; else process.env.IAP_AUDIENCE = saved; });

test('valid token returns token email, ignoring body/query', async () => {
  const r = await requireIap(reqWith(sign(), { body: { email: 'evil@x.com' }, query: { email: 'evil@x.com' } }), mkClient());
  assert.deepEqual(r, { email: 'op@example.com' });
});

test('unknown signing key → 401', async () => {
  await rejects(requireIap(reqWith(sign({}, { key: keypair().privateKey })), mkClient()), 401, 'unauthorized');
});

test('other audience → 401', async () => {
  await rejects(requireIap(reqWith(sign({ aud: 'other' })), mkClient()), 401, 'unauthorized');
});

test('wrong issuer → 401', async () => {
  await rejects(requireIap(reqWith(sign({ iss: 'https://evil.example' })), mkClient()), 401, 'unauthorized');
});

test('expired → 401', async () => {
  const past = Math.floor(Date.now() / 1000) - 3600;
  await rejects(requireIap(reqWith(sign({ iat: past - 300, exp: past })), mkClient()), 401, 'unauthorized');
});

test('missing, empty and garbage token → 401', async () => {
  await rejects(requireIap(reqWith(undefined), mkClient()), 401, 'unauthorized');
  await rejects(requireIap(reqWith(''), mkClient()), 401, 'unauthorized');
  await rejects(requireIap(reqWith('not-a-jwt'), mkClient()), 401, 'unauthorized');
});

test('non-ES256 token → 401', async () => {
  await rejects(requireIap(reqWith(sign({}, { alg: 'HS256' })), mkClient()), 401, 'unauthorized');
});

test('no email claim → 401', async () => {
  await rejects(requireIap(reqWith(sign({ email: undefined })), mkClient()), 401, 'unauthorized');
});

test('key fetch failure → 401', async () => {
  const c = mkClient();
  c.getIapPublicKeys = async () => { throw new Error('network'); };
  await rejects(requireIap(reqWith(sign()), c), 401, 'unauthorized');
});

test('IAP_AUDIENCE unset → 503 even with valid token', async () => {
  delete process.env.IAP_AUDIENCE;
  await rejects(requireIap(reqWith(sign()), mkClient()), 503, 'not_configured');
});
