import { query } from '../config/db.js';
import { randomToken, sha256 } from '../utils/secure.js';

/** Creates a one-time token (only its hash is stored) and invalidates older unused ones of the same type. */
export async function createEmailToken(userId, type, minutes) {
  const raw = randomToken();
  await query('UPDATE email_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND type = ? AND used_at IS NULL', [userId, type]);
  await query(
    'INSERT INTO email_tokens (user_id, type, token_hash, expires_at) VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE))',
    [userId, type, sha256(raw), minutes],
  );
  return raw;
}

/** Atomically burns a token. Returns the user id, or null if it is unknown, used or expired. */
export async function consumeEmailToken(raw, type) {
  const hash = sha256(raw);
  const r = await query(
    'UPDATE email_tokens SET used_at = UTC_TIMESTAMP() WHERE token_hash = ? AND type = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()',
    [hash, type],
  );
  if (r.affectedRows !== 1) return null;
  const rows = await query('SELECT user_id FROM email_tokens WHERE token_hash = ?', [hash]);
  return rows[0]?.user_id ?? null;
}
