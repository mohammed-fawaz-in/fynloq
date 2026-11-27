import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { asyncHandler, conflict, badRequest, forbidden, HttpError } from '../utils/errors.js';
import {
  parse, registerSchema, loginSchema, tokenSchema, forgotSchema, resetSchema, changePasswordSchema,
  codeSchema, mfaLoginSchema, disable2faSchema, deleteAccountSchema,
} from '../utils/validators.js';
import { signToken, signMfaToken, verifyMfaToken, setAuthCookie, clearAuthCookie, requireAuth, requireVerified } from '../middleware/auth.js';
import { rateLimit, getIp } from '../middleware/security.js';
import { createEmailToken, consumeEmailToken } from '../services/emailTokens.js';
import { sendMail, verifyEmailMail, resetPasswordMail } from '../services/mailer.js';
import { generateSecret, verifyTotp, otpauthUri } from '../utils/totp.js';
import { encrypt, decrypt, generateBackupCodes, hashBackupCode, normalizeBackupCode } from '../utils/secure.js';

const router = Router();
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
const byUser = (r) => `u${r.user.id}`;
const sqlDate = (d) => d.toISOString().slice(0, 19).replace('T', ' ');

// A real bcrypt hash of a random value: lets us spend the same time when the email doesn't exist
// (prevents telling attackers which emails are registered by response time).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-' + Math.random(), 10);

const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email, currency: u.currency,
  emailVerified: !!u.email_verified_at, isAdmin: !!u.is_admin, totpEnabled: !!u.totp_enabled,
});

const isLocked = (u) => u.locked_until && new Date(`${String(u.locked_until).replace(' ', 'T')}Z`) > new Date();

async function recordFailure(u) {
  const fails = u.failed_attempts + 1;
  const lock = fails >= MAX_FAILS ? sqlDate(new Date(Date.now() + LOCK_MINUTES * 60000)) : null;
  await query('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?', [lock ? 0 : fails, lock, u.id]);
}

async function finishLogin(res, u, mfa) {
  await query('UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = UTC_TIMESTAMP() WHERE id = ?', [u.id]);
  setAuthCookie(res, signToken(u, mfa));
  res.json({ ok: true, data: { user: publicUser(u) } });
}

/** Accepts a 6-digit authenticator code (single use) or a one-time backup code. */
async function checkSecondFactor(u, rawCode) {
  const code = String(rawCode || '').replace(/\s/g, '');
  if (/^\d{6}$/.test(code)) {
    if (!u.totp_secret_enc) return false;
    const step = verifyTotp(decrypt(u.totp_secret_enc), code, { lastStep: u.totp_last_step });
    if (step === null) return false;
    // Atomic anti-replay: succeeds only if this step is newer than any step already used.
    const r = await query('UPDATE users SET totp_last_step = ? WHERE id = ? AND (totp_last_step IS NULL OR totp_last_step < ?)', [step, u.id, step]);
    return r.affectedRows === 1;
  }
  if (normalizeBackupCode(code).length === 10 && u.backup_codes) {
    const list = JSON.parse(u.backup_codes);
    const h = hashBackupCode(code);
    if (!list.includes(h)) return false;
    const r = await query('UPDATE users SET backup_codes = ? WHERE id = ? AND backup_codes = ?', [JSON.stringify(list.filter((x) => x !== h)), u.id, u.backup_codes]);
    return r.affectedRows === 1; // each backup code works exactly once
  }
  return false;
}

async function sendVerification(user) {
  const raw = await createEmailToken(user.id, 'verify', 24 * 60);
  return sendMail({ to: user.email, ...verifyEmailMail(user.name, `${env.clientOrigin}/verify-email?token=${raw}`) });
}

/* ---------------------------------------------------------------- sign up */
router.post(
  '/register',
  rateLimit('reg-h', { windowMs: 3600_000, max: env.signupPerHourPerIp, message: 'Too many sign-ups from this network. Try again later.' }),
  rateLimit('reg-d', { windowMs: 86_400_000, max: env.signupPerDayPerIp, message: 'Too many sign-ups from this network today.' }),
  rateLimit('reg-all', { windowMs: 86_400_000, max: env.signupDailyGlobal, keyFn: () => 'all', message: 'Sign-ups are paused for today. Please try again tomorrow.' }),
  asyncHandler(async (req, res) => {
    const { name, email, password } = parse(registerSchema, req.body);
    const hash = await bcrypt.hash(password, env.bcryptRounds);
    let id;
    try {
      const r = await query('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', [name, email, hash]);
      id = r.insertId;
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') throw conflict('An account with this email already exists', 'EMAIL_TAKEN');
      throw e;
    }
    const user = { id, name, email, currency: 'INR', token_version: 0, email_verified_at: null, is_admin: 0, totp_enabled: 0 };
    const emailSent = await sendVerification(user);
    setAuthCookie(res, signToken(user, false));
    res.status(201).json({ ok: true, data: { user: publicUser(user), emailSent } });
  }),
);

/* ------------------------------------------------------------------ login */
router.post(
  '/login',
  rateLimit('login-ip', { windowMs: 15 * 60_000, max: 30, message: 'Too many login attempts. Try again in a few minutes.' }),
  rateLimit('login-email', {
    windowMs: 15 * 60_000, max: 10,
    keyFn: (req) => `${getIp(req)}|${String(req.body?.email || '').toLowerCase()}`,
    message: 'Too many login attempts. Try again in a few minutes.',
  }),
  asyncHandler(async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const rows = await query(
      'SELECT id, name, email, currency, password_hash, failed_attempts, locked_until, token_version, email_verified_at, is_admin, disabled_at, totp_enabled FROM users WHERE email = ?', [email]);
    const u = rows[0];

    if (u && isLocked(u)) {
      await bcrypt.compare(password, DUMMY_HASH);
      throw new HttpError(423, 'Account temporarily locked after repeated failures. Try again in 15 minutes.', 'LOCKED');
    }
    const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
    if (!u || !ok) {
      if (u) await recordFailure(u);
      throw new HttpError(401, 'Incorrect email or password', 'BAD_CREDENTIALS'); // same message for both cases
    }
    if (u.disabled_at) throw new HttpError(403, 'This account has been disabled.', 'ACCOUNT_DISABLED');
    if (u.totp_enabled) {
      // Password was right, but NO session yet: the second factor is required first.
      return res.json({ ok: true, data: { mfaRequired: true, mfaToken: signMfaToken(u) } });
    }
    await finishLogin(res, u, false);
  }),
);

router.post(
  '/login/2fa',
  rateLimit('mfa-ip', { windowMs: 15 * 60_000, max: 30, message: 'Too many attempts. Try again in a few minutes.' }),
  rateLimit('mfa-tok', { windowMs: 15 * 60_000, max: 10, keyFn: (req) => `${getIp(req)}|${String(req.body?.mfaToken || '').slice(-24)}`, message: 'Too many attempts. Try again in a few minutes.' }),
  asyncHandler(async (req, res) => {
    const { mfaToken, code } = parse(mfaLoginSchema, req.body);
    const p = verifyMfaToken(mfaToken);
    if (!p) throw new HttpError(401, 'That sign-in step expired. Please log in again.', 'MFA_EXPIRED');
    const rows = await query(
      'SELECT id, name, email, currency, failed_attempts, locked_until, token_version, email_verified_at, is_admin, disabled_at, totp_enabled, totp_secret_enc, totp_last_step, backup_codes FROM users WHERE id = ?', [Number(p.sub)]);
    const u = rows[0];
    if (!u || u.token_version !== p.tv || !u.totp_enabled) throw new HttpError(401, 'That sign-in step expired. Please log in again.', 'MFA_EXPIRED');
    if (u.disabled_at) throw new HttpError(403, 'This account has been disabled.', 'ACCOUNT_DISABLED');
    if (isLocked(u)) throw new HttpError(423, 'Account temporarily locked after repeated failures. Try again in 15 minutes.', 'LOCKED');
    if (!(await checkSecondFactor(u, code))) {
      await recordFailure(u);
      throw new HttpError(401, 'That code is not correct', 'BAD_CODE');
    }
    await finishLogin(res, u, true);
  }),
);

router.get('/me', requireAuth, (req, res) => res.json({ ok: true, data: { user: req.user } }));

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

// Invalidates every existing session for this user (stolen-cookie / lost-device response).
router.post('/logout-all', requireAuth, asyncHandler(async (req, res) => {
  await query('UPDATE users SET token_version = token_version + 1 WHERE id = ?', [req.user.id]);
  clearAuthCookie(res);
  res.json({ ok: true });
}));

/* ------------------------------------------------------- email verification */
router.post('/verify-email',
  rateLimit('verify', { windowMs: 3600_000, max: 30, message: 'Too many attempts. Try again later.' }),
  asyncHandler(async (req, res) => {
    const { token } = parse(tokenSchema, req.body);
    const uid = await consumeEmailToken(token, 'verify');
    if (!uid) throw badRequest('This link is invalid or has expired. Request a new one from the app.', 'TOKEN_INVALID');
    await query('UPDATE users SET email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP()) WHERE id = ?', [uid]);
    res.json({ ok: true });
  }));

router.post('/resend-verification', requireAuth,
  rateLimit('resend', { windowMs: 3600_000, max: 3, keyFn: byUser, message: 'You already requested several emails. Check your inbox and spam folder, or try again in an hour.' }),
  asyncHandler(async (req, res) => {
    if (req.user.emailVerified) return res.json({ ok: true, data: { alreadyVerified: true } });
    const emailSent = await sendVerification(req.user);
    res.json({ ok: true, data: { emailSent } });
  }));

/* ----------------------------------------------------------- password reset */
router.post('/forgot',
  rateLimit('forgot-ip', { windowMs: 3600_000, max: 5, message: 'Too many requests. Try again later.' }),
  rateLimit('forgot-email', { windowMs: 3600_000, max: 3, keyFn: (r) => String(r.body?.email || '').toLowerCase(), message: 'Too many requests for this email. Try again later.' }),
  asyncHandler(async (req, res) => {
    const { email } = parse(forgotSchema, req.body);
    const rows = await query('SELECT id, name, email, disabled_at FROM users WHERE email = ?', [email]);
    const u = rows[0];
    if (u && !u.disabled_at) {
      const raw = await createEmailToken(u.id, 'reset', 30);
      await sendMail({ to: u.email, ...resetPasswordMail(u.name, `${env.clientOrigin}/reset-password?token=${raw}`) });
    }
    // Same answer whether or not the email exists, so this form can't be used to find registered emails.
    res.json({ ok: true, data: { message: 'If that email has an account, a reset link is on its way.' } });
  }));

router.post('/reset',
  rateLimit('reset', { windowMs: 3600_000, max: 20, message: 'Too many attempts. Try again later.' }),
  asyncHandler(async (req, res) => {
    const { token, password } = parse(resetSchema, req.body);
    const uid = await consumeEmailToken(token, 'reset');
    if (!uid) throw badRequest('This reset link is invalid or has expired. Request a new one.', 'TOKEN_INVALID');
    const hash = await bcrypt.hash(password, env.bcryptRounds);
    // token_version+1 signs the user out everywhere; clicking the emailed link also proves they own the address.
    await query(
      'UPDATE users SET password_hash = ?, token_version = token_version + 1, failed_attempts = 0, locked_until = NULL, email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP()) WHERE id = ?',
      [hash, uid]);
    res.json({ ok: true });
  }));

/* ------------------------------------------------------------- account */
router.post('/change-password', requireAuth,
  rateLimit('chgpw', { windowMs: 3600_000, max: 10, keyFn: byUser }),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = parse(changePasswordSchema, req.body);
    const [u] = await query('SELECT password_hash, token_version FROM users WHERE id = ?', [req.user.id]);
    if (!(await bcrypt.compare(currentPassword, u.password_hash))) throw new HttpError(401, 'Current password is incorrect', 'BAD_CREDENTIALS');
    const hash = await bcrypt.hash(newPassword, env.bcryptRounds);
    await query('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [hash, req.user.id]);
    setAuthCookie(res, signToken({ id: req.user.id, token_version: u.token_version + 1 }, req.sessionMfa)); // other devices are signed out
    res.json({ ok: true });
  }));

router.delete('/account', requireAuth,
  rateLimit('delacct', { windowMs: 3600_000, max: 5, keyFn: byUser }),
  asyncHandler(async (req, res) => {
    const { password, code } = parse(deleteAccountSchema, req.body);
    if (req.user.isAdmin) throw forbidden('Admin accounts cannot be deleted from the app.');
    const [u] = await query('SELECT id, password_hash, totp_enabled, totp_secret_enc, totp_last_step, backup_codes FROM users WHERE id = ?', [req.user.id]);
    if (!(await bcrypt.compare(password, u.password_hash))) throw new HttpError(401, 'Password is incorrect', 'BAD_CREDENTIALS');
    if (u.totp_enabled && !(await checkSecondFactor(u, code))) throw new HttpError(401, 'That code is not correct', 'BAD_CODE');
    await query('DELETE FROM users WHERE id = ?', [req.user.id]); // FK cascades remove every record of this user
    clearAuthCookie(res);
    res.json({ ok: true });
  }));

/* ------------------------------------------------------ two-factor (TOTP) */
router.post('/2fa/setup', requireAuth, requireVerified,
  rateLimit('2fa-setup', { windowMs: 3600_000, max: 10, keyFn: byUser }),
  asyncHandler(async (req, res) => {
    const [u] = await query('SELECT totp_enabled FROM users WHERE id = ?', [req.user.id]);
    if (u.totp_enabled) throw conflict('Two-factor login is already on', '2FA_ALREADY_ON');
    const secret = generateSecret();
    await query('UPDATE users SET totp_secret_enc = ?, totp_last_step = NULL WHERE id = ?', [encrypt(secret), req.user.id]);
    const uri = otpauthUri({ secret, email: req.user.email });
    let qr = null;
    try { qr = await (await import('qrcode')).default.toDataURL(uri, { margin: 1, width: 220 }); } catch { /* the text secret still works */ }
    res.json({ ok: true, data: { secret, uri, qr } });
  }));

router.post('/2fa/enable', requireAuth, requireVerified,
  rateLimit('2fa-enable', { windowMs: 15 * 60_000, max: 10, keyFn: byUser }),
  asyncHandler(async (req, res) => {
    const { code } = parse(codeSchema, req.body);
    const [u] = await query('SELECT totp_enabled, totp_secret_enc, token_version FROM users WHERE id = ?', [req.user.id]);
    if (u.totp_enabled) throw conflict('Two-factor login is already on', '2FA_ALREADY_ON');
    if (!u.totp_secret_enc) throw badRequest('Start the setup first', '2FA_NOT_STARTED');
    const step = verifyTotp(decrypt(u.totp_secret_enc), code);
    if (step === null) throw badRequest('That code is not correct. Check your phone clock and try the newest code.', 'BAD_CODE');
    const codes = generateBackupCodes(8);
    await query('UPDATE users SET totp_enabled = 1, totp_last_step = ?, backup_codes = ? WHERE id = ?', [step, JSON.stringify(codes.map(hashBackupCode)), req.user.id]);
    setAuthCookie(res, signToken({ id: req.user.id, token_version: u.token_version }, true)); // this session now counts as 2FA-verified
    res.json({ ok: true, data: { backupCodes: codes } }); // shown ONCE; only hashes are stored
  }));

router.post('/2fa/disable', requireAuth,
  rateLimit('2fa-disable', { windowMs: 15 * 60_000, max: 10, keyFn: byUser }),
  asyncHandler(async (req, res) => {
    const { password, code } = parse(disable2faSchema, req.body);
    if (req.user.isAdmin) throw forbidden('Admin accounts must keep two-factor login on.');
    const [u] = await query('SELECT id, password_hash, token_version, totp_enabled, totp_secret_enc, totp_last_step, backup_codes FROM users WHERE id = ?', [req.user.id]);
    if (!u.totp_enabled) throw badRequest('Two-factor login is not on', '2FA_NOT_ON');
    if (!(await bcrypt.compare(password, u.password_hash))) throw new HttpError(401, 'Password is incorrect', 'BAD_CREDENTIALS');
    if (!(await checkSecondFactor(u, code))) throw new HttpError(401, 'That code is not correct', 'BAD_CODE');
    await query('UPDATE users SET totp_enabled = 0, totp_secret_enc = NULL, backup_codes = NULL, totp_last_step = NULL, token_version = token_version + 1 WHERE id = ?', [req.user.id]);
    setAuthCookie(res, signToken({ id: req.user.id, token_version: u.token_version + 1 }, false));
    res.json({ ok: true });
  }));

export default router;
