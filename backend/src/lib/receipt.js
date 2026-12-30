const crypto = require('crypto');

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

// AI-Pilot [AAP-832]: 'WR-' + 26 Crockford base32 chars from 128 random bits (2 zero pad bits)
function newReceiptId() {
  let n = BigInt('0x' + crypto.randomBytes(16).toString('hex')) << 2n;
  let out = '';
  for (let i = 0; i < 26; i++) {
    out = ALPHABET[Number(n & 31n)] + out;
    n >>= 5n;
  }
  return 'WR-' + out;
}

module.exports = { newReceiptId };
