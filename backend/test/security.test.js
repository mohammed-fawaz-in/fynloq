import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = 'x'.repeat(48);
process.env.CLIENT_ORIGIN = 'https://fynloq.example';

const { csrfGuard } = await import('../src/middleware/security.js');
const { requireAuth, requireVerified, requireAdmin, signToken } = await import('../src/middleware/auth.js');
const jwt = (await import('jsonwebtoken')).default;

const run = (mw, req) => new Promise((resolve) => mw(req, {}, (err) => resolve(err)));

test('CSRF guard: POST needs custom header and same origin', async () => {
  const base = { method: 'POST', headers: {} };
  assert.equal((await run(csrfGuard, base)).code, 'CSRF');
  assert.equal((await run(csrfGuard, { method: 'POST', headers: { 'x-requested-with': 'fynloq', origin: 'https://evil.example' } })).code, 'CSRF');
  assert.equal(await run(csrfGuard, { method: 'POST', headers: { 'x-requested-with': 'fynloq', origin: 'https://fynloq.example' } }), undefined);
  assert.equal(await run(csrfGuard, { method: 'GET', headers: {} }), undefined);
});

test('auth middleware rejects missing, garbage and wrongly-signed tokens (before touching the DB)', async () => {
  assert.equal((await run(requireAuth, { cookies: {} })).status, 401);
  assert.equal((await run(requireAuth, { cookies: { fynloq_token: 'garbage' } })).status, 401);
  const forged = jwt.sign({ sub: '1', tv: 0 }, 'a-different-secret-that-is-long-enough-123456', { algorithm: 'HS256' });
  assert.equal((await run(requireAuth, { cookies: { fynloq_token: forged } })).status, 401);
  const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from('{"sub":"1","tv":0}').toString('base64url')}.`;
  assert.equal((await run(requireAuth, { cookies: { fynloq_token: none } })).status, 401);
});

test('signToken carries only id, version and the 2FA flag', () => {
  const t = signToken({ id: 7, token_version: 2 }, true);
  const p = jwt.verify(t, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  assert.equal(p.sub, '7');
  assert.equal(p.tv, 2);
  assert.equal(p.mfa, true);
  assert.deepEqual(Object.keys(p).sort(), ['exp', 'iat', 'mfa', 'sub', 'tv']);
});

test('an mfa-step token can never be used as a session cookie', async () => {
  const { signMfaToken } = await import('../src/middleware/auth.js');
  const t = signMfaToken({ id: 1, token_version: 0 });
  assert.equal((await run(requireAuth, { cookies: { fynloq_token: t } })).status, 401);
});

test('requireVerified blocks unconfirmed emails', async () => {
  assert.equal((await run(requireVerified, { user: { emailVerified: false } })).code, 'EMAIL_NOT_VERIFIED');
  assert.equal(await run(requireVerified, { user: { emailVerified: true } }), undefined);
});

test('ADMIN GATE: non-admins see 404; admins need verified email, 2FA enabled AND a 2FA-verified session', async () => {
  const mk = (o) => ({ user: { isAdmin: true, emailVerified: true, totpEnabled: true, ...o.user }, sessionMfa: o.mfa ?? true });
  assert.equal((await run(requireAdmin, { user: { isAdmin: false }, sessionMfa: true })).status, 404);
  assert.equal((await run(requireAdmin, {})).status, 404);
  assert.equal((await run(requireAdmin, mk({ user: { emailVerified: false } }))).code, 'ADMIN_2FA_REQUIRED');
  assert.equal((await run(requireAdmin, mk({ user: { totpEnabled: false } }))).code, 'ADMIN_2FA_REQUIRED');
  assert.equal((await run(requireAdmin, mk({ mfa: false }))).code, 'ADMIN_2FA_REQUIRED');
  assert.equal(await run(requireAdmin, mk({})), undefined);
});

test('getIp ignores spoofable X-Forwarded-For unless behind a trusted proxy', async () => {
  const { getIp } = await import('../src/middleware/security.js');
  delete process.env.VERCEL; delete process.env.TRUST_PROXY;
  const req = { headers: { 'x-forwarded-for': '6.6.6.6' }, socket: { remoteAddress: '1.2.3.4' } };
  assert.equal(getIp(req), '1.2.3.4');
  process.env.TRUST_PROXY = 'true';
  assert.equal(getIp(req), '6.6.6.6');
  delete process.env.TRUST_PROXY;
});
