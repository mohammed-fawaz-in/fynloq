import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { HttpError } from '../utils/errors.js';

export function getIp(req) {
  const h = req.headers;
  // Forwarded headers are only trustworthy behind a proxy that overwrites them.
  // On Vercel that is always true; elsewhere set TRUST_PROXY=true only if you run behind your own proxy.
  // Otherwise a client could invent X-Forwarded-For values to dodge every rate limit.
  let raw;
  if (process.env.VERCEL) raw = h['x-vercel-forwarded-for'] || h['x-forwarded-for'];
  else if (process.env.TRUST_PROXY === 'true') raw = h['x-forwarded-for'];
  raw = raw || req.socket?.remoteAddress || 'unknown';
  return String(raw).split(',')[0].trim().slice(0, 64);
}

/**
 * CSRF defence in depth (cookie is already SameSite=Strict):
 *  1. state-changing requests must carry our custom header (browsers block cross-site custom headers),
 *  2. if an Origin header exists it must be our own site.
 */
export function csrfGuard(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.headers['x-requested-with'] !== 'fynloq') return next(new HttpError(403, 'Missing request header', 'CSRF'));
  const origin = req.headers.origin;
  if (origin && origin.replace(/\/$/, '') !== env.clientOrigin) return next(new HttpError(403, 'Origin not allowed', 'CSRF'));
  next();
}

/**
 * Fixed-window rate limiter stored in the database so the limit is shared by every
 * serverless instance (in-memory limiters do NOT work on Vercel).
 * keyFn returns the subject to limit (IP, IP+email, user id...).
 */
export function rateLimit(name, { windowMs, max, keyFn = getIp, message = 'Too many requests, please slow down.' }) {
  return async (req, res, next) => {
    try {
      const subject = String(keyFn(req) || 'anon').slice(0, 120);
      const key = `${name}:${subject}`;
      const windowStart = Math.floor(Date.now() / windowMs);
      await query(
        `INSERT INTO rate_limits (rl_key, window_start, hits) VALUES (?, ?, 1)
         ON DUPLICATE KEY UPDATE hits = IF(window_start = VALUES(window_start), hits + 1, 1), window_start = VALUES(window_start)`,
        [key, windowStart],
      );
      const rows = await query('SELECT hits FROM rate_limits WHERE rl_key = ?', [key]);
      const hits = rows[0]?.hits ?? 1;
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - hits)));
      if (hits > max) {
        const retry = Math.ceil(((windowStart + 1) * windowMs - Date.now()) / 1000);
        res.setHeader('Retry-After', String(retry));
        return next(new HttpError(429, message, 'RATE_LIMITED'));
      }
      if (Math.random() < 0.01) {
        query('DELETE FROM rate_limits WHERE window_start < ? AND rl_key LIKE ?', [windowStart - 2 * Math.ceil(86400000 / windowMs), `${name}:%`]).catch(() => {});
      }
      next();
    } catch (e) {
      next(e);
    }
  };
}

export function errorHandler(err, req, res, _next) {
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status >= 500) console.error('[error]', req.method, req.path, err.code || '', err.message); // never log bodies/tokens
  const body = {
    ok: false,
    error: {
      code: err.code || (status >= 500 ? 'SERVER_ERROR' : 'ERROR'),
      message: status >= 500 ? 'Something went wrong. Please try again.' : err.message,
      ...(err.details ? { details: err.details } : {}),
    },
  };
  res.status(status).json(body);
}
