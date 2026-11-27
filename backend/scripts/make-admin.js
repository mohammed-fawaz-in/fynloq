// Grants or removes admin rights. Run ONLY by you, with direct database access:
//   npm run make-admin -- you@example.com           (grant)
//   npm run make-admin -- you@example.com --revoke  (remove)
// There is intentionally NO web/API route that can do this, so no user can promote themselves.
import { getPool } from '../src/config/db.js';

const email = (process.argv[2] || '').trim().toLowerCase();
const revoke = process.argv.includes('--revoke');
if (!email || email.startsWith('--')) {
  console.error('Usage: npm run make-admin -- <email> [--revoke]');
  process.exit(1);
}
const pool = getPool();
try {
  const [r] = await pool.query('UPDATE users SET is_admin = ? WHERE email = ?', [revoke ? 0 : 1, email]);
  if (!r.affectedRows) console.error(`No user with email ${email}. Register that account in the app first.`), process.exitCode = 1;
  else console.log(`${email} is ${revoke ? 'no longer an admin' : 'now an admin'}. ${revoke ? '' : 'They must turn on 2FA in Settings and sign in again to use /app/admin.'}`);
} catch (e) {
  console.error('Failed:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
