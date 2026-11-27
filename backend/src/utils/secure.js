import crypto from 'node:crypto';
import { env } from '../config/env.js';

const key = () => crypto.createHash('sha256').update(`fynloq-2fa-v1:${env.encryptionKey || env.jwtSecret}`).digest();

/** AES-256-GCM. Output: iv.tag.ciphertext (base64url). Used for 2FA secrets stored in the database. */
export function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString('base64url')).join('.');
}

export function decrypt(blob) {
  const [iv, tag, ct] = String(blob).split('.').map((p) => Buffer.from(p, 'base64url'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
}

export const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
export const randomToken = () => crypto.randomBytes(32).toString('hex');

const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alike characters
export function generateBackupCodes(n = 8) {
  return Array.from({ length: n }, () => {
    const raw = Array.from(crypto.randomBytes(10), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
}
export const normalizeBackupCode = (c) => String(c || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const hashBackupCode = (c) => sha256(normalizeBackupCode(c));
