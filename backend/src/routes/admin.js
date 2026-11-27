// Admin API. Mounted behind requireAuth + requireAdmin (see app.js): non-admins get a 404, admins need verified email + 2FA this session.
// Deliberately exposes NO financial data (no transactions, budgets or AI chats): only account metadata and usage counts.
import { Router } from 'express';
import { query } from '../config/db.js';
import { env } from '../config/env.js';
import { asyncHandler, forbidden, notFound, badRequest } from '../utils/errors.js';
import { parse, idParam, adminUsersQuerySchema, adminDeleteSchema } from '../utils/validators.js';
import { getIp } from '../middleware/security.js';

const router = Router();

const audit = (req, action, target) =>
  query('INSERT INTO admin_audit_log (admin_id, action, target_user_id, target_email, ip) VALUES (?,?,?,?,?)',
    [req.user.id, action, target?.id ?? null, target?.email ?? null, getIp(req)]);

router.get('/stats', asyncHandler(async (_req, res) => {
  const [u] = await query(`SELECT COUNT(*) AS total,
      SUM(email_verified_at IS NOT NULL) AS verified,
      SUM(disabled_at IS NOT NULL) AS disabled,
      SUM(totp_enabled = 1) AS with2fa,
      SUM(created_at > (UTC_TIMESTAMP() - INTERVAL 1 DAY)) AS new24h,
      SUM(created_at > (UTC_TIMESTAMP() - INTERVAL 7 DAY)) AS new7d
    FROM users`);
  const [t] = await query('SELECT COUNT(*) AS n FROM transactions');
  const [ai] = await query("SELECT COUNT(*) AS n FROM ai_messages WHERE role = 'user' AND created_at >= UTC_DATE()");
  const num = (v) => Number(v || 0);
  res.json({ ok: true, data: {
    users: { total: num(u.total), verified: num(u.verified), disabled: num(u.disabled), with2fa: num(u.with2fa), new24h: num(u.new24h), new7d: num(u.new7d) },
    transactions: num(t.n),
    ai: { usedToday: num(ai.n), poolDaily: env.aiPoolDaily },
  } });
}));

// Config checks only report whether things are set up. They never reveal a key or secret.
router.get('/health', asyncHandler(async (_req, res) => {
  let db = true;
  try { await query('SELECT 1'); } catch { db = false; }
  const mailOk = Boolean(env.mailProvider && env.mailApiKey && env.mailFrom);
  res.json({ ok: true, data: {
    database: db,
    email: { configured: mailOk, provider: env.mailProvider || 'none' },
    ai: { primary: Boolean(env.aiApiKey), fallback: Boolean(env.ai2ApiKey) },
  } });
}));

router.get('/signups', asyncHandler(async (_req, res) => {
  const rows = await query(`SELECT DATE(created_at) AS d, COUNT(*) AS n FROM users WHERE created_at >= (UTC_DATE() - INTERVAL 13 DAY) GROUP BY DATE(created_at)`);
  const map = new Map(rows.map((r) => [new Date(r.d).toISOString().slice(0, 10), Number(r.n)]));
  const out = [];
  for (let i = 13; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); out.push({ date: d, count: map.get(d) || 0 }); }
  res.json({ ok: true, data: out });
}));

router.get('/users', asyncHandler(async (req, res) => {
  const { q, page, pageSize } = parse(adminUsersQuerySchema, req.query);
  const like = q ? `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  const where = like ? 'WHERE u.email LIKE ? OR u.name LIKE ?' : '';
  const params = like ? [like, like] : [];
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM users u ${where}`, params);
  const rows = await query(
    `SELECT u.id, u.name, u.email, u.is_admin, u.email_verified_at, u.disabled_at, u.totp_enabled, u.created_at, u.last_login_at,
            (SELECT COUNT(*) FROM transactions t WHERE t.user_id = u.id) AS tx_count
       FROM users u ${where} ORDER BY u.id DESC LIMIT ${Number(pageSize)} OFFSET ${(page - 1) * pageSize}`, params);
  res.json({ ok: true, data: { total: Number(total), page, pageSize, users: rows.map((r) => ({
    id: r.id, name: r.name, email: r.email, isAdmin: !!r.is_admin, verified: !!r.email_verified_at, disabled: !!r.disabled_at,
    twoFactor: !!r.totp_enabled, createdAt: r.created_at, lastLoginAt: r.last_login_at, transactions: Number(r.tx_count),
  })) } });
}));

async function targetUser(req) {
  const id = parse(idParam, req.params.id);
  if (id === req.user.id) throw forbidden('You cannot do this to your own account.');
  const [t] = await query('SELECT id, email, is_admin FROM users WHERE id = ?', [id]);
  if (!t) throw notFound('User not found');
  if (t.is_admin) throw forbidden('Admin accounts cannot be changed from the panel.'); // admins are managed only in the database
  return t;
}

router.post('/users/:id/disable', asyncHandler(async (req, res) => {
  const t = await targetUser(req);
  await query('UPDATE users SET disabled_at = UTC_TIMESTAMP(), token_version = token_version + 1 WHERE id = ?', [t.id]); // also ends their sessions
  await audit(req, 'disable_user', t);
  res.json({ ok: true });
}));

router.post('/users/:id/enable', asyncHandler(async (req, res) => {
  const t = await targetUser(req);
  await query('UPDATE users SET disabled_at = NULL WHERE id = ?', [t.id]);
  await audit(req, 'enable_user', t);
  res.json({ ok: true });
}));

// Rescue for people whose confirmation email never arrived (e.g. landed in spam).
router.post('/users/:id/verify-email', asyncHandler(async (req, res) => {
  const t = await targetUser(req);
  await query('UPDATE users SET email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP()) WHERE id = ?', [t.id]);
  await audit(req, 'verify_email', t);
  res.json({ ok: true });
}));

router.post('/users/:id/force-logout', asyncHandler(async (req, res) => {
  const t = await targetUser(req);
  await query('UPDATE users SET token_version = token_version + 1 WHERE id = ?', [t.id]);
  await audit(req, 'force_logout', t);
  res.json({ ok: true });
}));

router.delete('/users/:id', asyncHandler(async (req, res) => {
  const t = await targetUser(req);
  const { confirmEmail } = parse(adminDeleteSchema, req.body);
  if (confirmEmail !== t.email) throw badRequest('Type the user\'s exact email to confirm deletion.', 'CONFIRM_MISMATCH');
  await audit(req, 'delete_user', t);
  await query('DELETE FROM users WHERE id = ?', [t.id]);
  res.json({ ok: true });
}));

router.get('/audit', asyncHandler(async (_req, res) => {
  const rows = await query(
    `SELECT a.id, a.action, a.target_email, a.ip, a.created_at, u.email AS admin_email
       FROM admin_audit_log a LEFT JOIN users u ON u.id = a.admin_id ORDER BY a.id DESC LIMIT 100`);
  res.json({ ok: true, data: rows.map((r) => ({ id: r.id, action: r.action, targetEmail: r.target_email, ip: r.ip, createdAt: r.created_at, admin: r.admin_email })) });
}));

export default router;
