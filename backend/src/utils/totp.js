// RFC 6238 TOTP (authenticator apps: Google Authenticator, Microsoft Authenticator, Authy, 1Password...).
// Implemented with node:crypto only, so there is no third-party code in the 2FA path.
import crypto from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf) {
  let bits = 0; let value = 0; let out = '';
  for (const b of buf) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(str) {
  const clean = String(str).replace(/=+$/, '').replace(/\s/g, '').toUpperCase();
  let bits = 0; let value = 0; const out = [];
  for (const c of clean) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) throw new Error('Invalid base32');
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export const generateSecret = () => base32Encode(crypto.randomBytes(20));

export function hotp(secretBuf, counter, digits = 6) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', secretBuf).update(msg).digest();
  const off = h[h.length - 1] & 0x0f;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}

export const timeStep = (nowMs = Date.now(), period = 30) => Math.floor(nowMs / 1000 / period);
export const totpAt = (secretB32, nowMs = Date.now(), digits = 6, period = 30) =>
  hotp(base32Decode(secretB32), timeStep(nowMs, period), digits);

function safeEq(a, b) {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * Returns the matched time step, or null. Accepts +-1 step of clock drift.
 * Steps <= lastStep are rejected so a code (e.g. one shoulder-surfed) cannot be used twice.
 */
export function verifyTotp(secretB32, code, { nowMs = Date.now(), window = 1, lastStep = null } = {}) {
  const c = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return null;
  const secret = base32Decode(secretB32);
  const now = timeStep(nowMs);
  for (let s = now - window; s <= now + window; s++) {
    if (lastStep !== null && lastStep !== undefined && s <= Number(lastStep)) continue;
    if (safeEq(hotp(secret, s), c)) return s;
  }
  return null;
}

export const otpauthUri = ({ secret, email, issuer = 'Fynloq' }) =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
