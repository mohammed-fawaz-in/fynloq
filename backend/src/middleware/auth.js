import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { HttpError, unauthorized, notFound, forbidden, asyncHandler } from '../utils/errors.js';

export const COOKIE_NAME = 'fynloq_token';

/** `mfa` records whether this session passed a second factor (admins must have it). */
export function signToken(user, mfa = false) {
  return jwt.sign({ sub: String(user.id), tv: user.token_version, mfa: !!mfa }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: `${env.jwtDays}d`,
  });
}

/** Short-lived token proving the password step passed; it grants NO access by itself. */
export const signMfaToken = (user) =>
  jwt.sign({ sub: String(user.id), tv: user.token_version, purpose: 'mfa' }, env.jwtSecret, { algorithm: 'HS256', expiresIn: '5m' });

export function verifyMfaToken(token) {
  try {
    const p = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    return p.purpose === 'mfa' ? p : null;
  } catch { return null; }
}

export function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,          // JavaScript cannot read it -> XSS cannot steal the token
    secure: env.isProd,      // HTTPS only in production
    sameSite: 'strict',      // not sent on cross-site requests -> blocks CSRF
    maxAge: env.jwtDays * 86400000,
    path: '/',
  });
}

export const clearAuthCookie = (res) =>
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: env.isProd, sameSite: 'strict', path: '/' });

/** Verifies the cookie, then re-loads the user so deleted/disabled users and logout-all tokens stop working at once. */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) throw unauthorized();
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw unauthorized('Session expired, please sign in again', 'TOKEN_INVALID');
  }
  if (payload.purpose) throw unauthorized('Session expired, please sign in again', 'TOKEN_INVALID'); // an mfa token is not a session
  const rows = await query(
    'SELECT id, name, email, currency, token_version, email_verified_at, is_admin, disabled_at, totp_enabled FROM users WHERE id = ?',
    [Number(payload.sub)],
  );
  const u = rows[0];
  if (!u || u.token_version !== payload.tv) throw unauthorized('Session expired, please sign in again', 'TOKEN_INVALID');
  if (u.disabled_at) throw new HttpError(403, 'This account has been disabled.', 'ACCOUNT_DISABLED');
  // req.user.id ALWAYS comes from the verified token, never from the request body/query.
  req.user = {
    id: u.id, name: u.name, email: u.email, currency: u.currency,
    emailVerified: !!u.email_verified_at, isAdmin: !!u.is_admin, totpEnabled: !!u.totp_enabled,
  };
  req.sessionMfa = payload.mfa === true;
  next();
});

/** Data routes need a confirmed email (stops throw-away / bot sign-ups). */
export function requireVerified(req, _res, next) {
  if (!req.user?.emailVerified) return next(new HttpError(403, 'Please confirm your email address to continue.', 'EMAIL_NOT_VERIFIED'));
  next();
}

/**
 * Admin gate. Re-checks the database flag on EVERY request (a cookie can never carry admin rights).
 *  - non-admins get 404, as if the route did not exist
 *  - admins must have a verified email, 2FA turned on, AND have signed in with their 2FA code this session
 */
export function requireAdmin(req, _res, next) {
  if (!req.user?.isAdmin) return next(notFound());
  if (!req.user.emailVerified) return next(forbidden('Admin accounts need a verified email.', 'ADMIN_2FA_REQUIRED'));
  if (!req.user.totpEnabled) return next(forbidden('Turn on two-factor login in Settings to use the admin panel.', 'ADMIN_2FA_REQUIRED'));
  if (!req.sessionMfa) return next(forbidden('Sign in again with your authenticator code to use the admin panel.', 'ADMIN_2FA_REQUIRED'));
  next();
}
