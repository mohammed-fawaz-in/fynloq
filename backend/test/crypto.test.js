// Dependency-free tests: TOTP (RFC 6238 vectors), 2FA secret encryption, backup codes, AI pool fairness.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = 'y'.repeat(48);
const { base32Encode, base32Decode, hotp, totpAt, verifyTotp, generateSecret } = await import('../src/utils/totp.js');
const { encrypt, decrypt, generateBackupCodes, hashBackupCode, normalizeBackupCode, sha256 } = await import('../src/utils/secure.js');
const { aiQuotaDecision } = await import('../src/utils/aiQuota.js');

const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890')); // RFC 6238 test secret

test('base32 round-trips', () => {
  const buf = Buffer.from('hello fynloq');
  assert.deepEqual(base32Decode(base32Encode(buf)), buf);
  assert.throws(() => base32Decode('not*valid'));
});

test('TOTP matches the RFC 6238 test vectors (SHA1)', () => {
  assert.equal(totpAt(RFC_SECRET, 59 * 1000, 8), '94287082');
  assert.equal(totpAt(RFC_SECRET, 1111111109 * 1000, 8), '07081804');
  assert.equal(totpAt(RFC_SECRET, 1234567890 * 1000, 8), '89005924');
  assert.equal(totpAt(RFC_SECRET, 59 * 1000, 6), '287082');
});

test('verifyTotp: accepts +-1 step, rejects far codes, and blocks replay', () => {
  const now = 1_700_000_000_000;
  const code = totpAt(RFC_SECRET, now);
  const step = verifyTotp(RFC_SECRET, code, { nowMs: now });
  assert.equal(typeof step, 'number');
  assert.equal(verifyTotp(RFC_SECRET, code, { nowMs: now + 30_000 }) !== null, true); // 1 step later still ok
  assert.equal(verifyTotp(RFC_SECRET, code, { nowMs: now + 120_000 }), null);          // 4 steps later rejected
  assert.equal(verifyTotp(RFC_SECRET, code, { nowMs: now, lastStep: step }), null);    // replay of the same code rejected
  assert.equal(verifyTotp(RFC_SECRET, '12345', { nowMs: now }), null);
  assert.equal(verifyTotp(RFC_SECRET, 'abcdef', { nowMs: now }), null);
});

test('generated secrets are random base32 and produce valid codes', () => {
  const a = generateSecret(); const b = generateSecret();
  assert.notEqual(a, b);
  assert.match(a, /^[A-Z2-7]{32}$/);
  assert.match(totpAt(a), /^\d{6}$/);
});

test('2FA secrets are encrypted (AES-GCM), randomised and tamper-evident', () => {
  const secret = 'JBSWY3DPEHPK3PXP';
  const e1 = encrypt(secret); const e2 = encrypt(secret);
  assert.notEqual(e1, e2);
  assert.ok(!e1.includes(secret));
  assert.equal(decrypt(e1), secret);
  const [iv, tag, ct] = e1.split('.');
  const flipped = `${iv}.${tag}.${Buffer.from(ct, 'base64url').map((b, i) => (i === 0 ? b ^ 1 : b)).toString('base64url')}`;
  assert.throws(() => decrypt(flipped));
});

test('backup codes: 8 unique, normalised, stored only as hashes', () => {
  const codes = generateBackupCodes(8);
  assert.equal(new Set(codes).size, 8);
  for (const c of codes) assert.match(c, /^[a-z2-9]{5}-[a-z2-9]{5}$/);
  assert.equal(hashBackupCode(codes[0]), hashBackupCode(codes[0].toUpperCase().replace('-', ' ')));
  assert.equal(normalizeBackupCode('ABCDE-fghjk'), 'abcdefghjk');
  assert.equal(hashBackupCode('abcde-fghjk').length, 64);
  assert.equal(sha256('a'), 'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb');
});

test('AI pool: guaranteed share, bounded borrowing, reserved slice, hard cap', () => {
  const cfg = { pool: 100, base: 3, max: 10, borrowFraction: 0.6 };
  assert.deepEqual(aiQuotaDecision({ ...cfg, userUsed: 0, poolUsed: 0 }), { allowed: true, guaranteed: true });
  assert.equal(aiQuotaDecision({ ...cfg, userUsed: 5, poolUsed: 30 }).allowed, true);              // borrowing while pool has room
  assert.equal(aiQuotaDecision({ ...cfg, userUsed: 5, poolUsed: 60 }).reason, 'RESERVED');         // last 40% kept for newcomers
  assert.equal(aiQuotaDecision({ ...cfg, userUsed: 2, poolUsed: 95 }).allowed, true);              // a newcomer still gets their share
  assert.equal(aiQuotaDecision({ ...cfg, userUsed: 10, poolUsed: 10 }).reason, 'USER_MAX');        // per-user hard cap
  assert.equal(aiQuotaDecision({ ...cfg, userUsed: 0, poolUsed: 100 }).reason, 'POOL_EMPTY');      // pool exhausted
});
