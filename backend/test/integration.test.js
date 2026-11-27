// End-to-end tests against a REAL database. They only run when RUN_DB_TESTS=1.
//   1) create an empty test database and run `npm run migrate` against it
//   2) RUN_DB_TESTS=1 DB_NAME=fynloq_test JWT_SECRET=... npm test
import test from 'node:test';
import assert from 'node:assert/strict';

const enabled = process.env.RUN_DB_TESTS === '1';
const T = { skip: enabled ? false : 'set RUN_DB_TESTS=1 to run DB integration tests' };

if (enabled) {
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  process.env.BCRYPT_ROUNDS = '4';
  process.env.SIGNUP_PER_HOUR_PER_IP = '1000';
  process.env.SIGNUP_PER_DAY_PER_IP = '1000';
  process.env.SIGNUP_DAILY_GLOBAL = '100000';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'integration-test-secret-integration-test-secret';
}

let server; let base;
const jar = {};
async function call(who, method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', 'x-requested-with': 'fynloq', ...(jar[who] ? { cookie: jar[who] } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const sc = res.headers.get('set-cookie');
  if (sc) jar[who] = sc.split(';')[0];
  return { status: res.status, json: await res.json().catch(() => ({})), res };
}

test('setup', T, async () => {
  const { createApp } = await import('../src/app.js');
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}`;
});

const stamp = Date.now();
const sql = async (q, p = []) => (await import('../src/config/db.js')).query(q, p);
const markVerified = (email) => sql('UPDATE users SET email_verified_at = UTC_TIMESTAMP() WHERE email = ?', [email]);
const A = { name: 'Alice Test', email: `alice${stamp}@test.dev`, password: 'AlicePass123' };
const B = { name: 'Bob Test', email: `bob${stamp}@test.dev`, password: 'BobbyPass123' };

test('register + login + me, duplicate email rejected, wrong password rejected', T, async () => {
  assert.equal((await call('A', 'POST', '/api/auth/register', A)).status, 201);
  assert.equal((await call('B', 'POST', '/api/auth/register', B)).status, 201);
  assert.equal((await call('x', 'POST', '/api/auth/register', A)).status, 409);
  assert.equal((await call('x', 'POST', '/api/auth/login', { email: A.email, password: 'WrongPass123' })).status, 401);
  // Unconfirmed email: can sign in but data routes are blocked
  assert.equal((await call('A', 'POST', '/api/auth/login', { email: A.email, password: A.password })).status, 200);
  const blocked = await call('A', 'GET', '/api/transactions');
  assert.equal(blocked.status, 403);
  assert.equal(blocked.json.error.code, 'EMAIL_NOT_VERIFIED');
  await markVerified(A.email); await markVerified(B.email);
  const me = await call('A', 'GET', '/api/auth/me');
  assert.equal(me.json.data.user.email, A.email);
  assert.equal(me.json.data.user.emailVerified, true);
  assert.equal(me.json.data.user.isAdmin, false);
});

test('email verification link: works once, rejects garbage', T, async () => {
  const { createEmailToken } = await import('../src/services/emailTokens.js');
  const email = `ver${stamp}@test.dev`;
  await call('V', 'POST', '/api/auth/register', { name: 'Ver Test', email, password: 'VerifyPass123' });
  const [u] = await sql('SELECT id FROM users WHERE email = ?', [email]);
  const raw = await createEmailToken(u.id, 'verify', 60);
  assert.equal((await call('V', 'POST', '/api/auth/verify-email', { token: 'x'.repeat(64) })).status, 400);
  assert.equal((await call('V', 'POST', '/api/auth/verify-email', { token: raw })).status, 200);
  assert.equal((await call('V', 'POST', '/api/auth/verify-email', { token: raw })).status, 400); // one-time
  assert.equal((await call('V', 'GET', '/api/transactions')).status, 200);
  await sql('DELETE FROM users WHERE id = ?', [u.id]);
});

test('password reset: one-time link, old password stops working, sessions revoked', T, async () => {
  const { createEmailToken } = await import('../src/services/emailTokens.js');
  const email = `rst${stamp}@test.dev`;
  await call('R', 'POST', '/api/auth/register', { name: 'Reset Test', email, password: 'OldPass12345' });
  const forgot = await call('x', 'POST', '/api/auth/forgot', { email });
  assert.equal(forgot.status, 200);
  assert.equal((await call('x', 'POST', '/api/auth/forgot', { email: `nobody${stamp}@test.dev` })).json.ok, true); // no account enumeration
  const [u] = await sql('SELECT id FROM users WHERE email = ?', [email]);
  const raw = await createEmailToken(u.id, 'reset', 30);
  assert.equal((await call('x', 'POST', '/api/auth/reset', { token: raw, password: 'weak' })).status, 422);
  assert.equal((await call('x', 'POST', '/api/auth/reset', { token: raw, password: 'BrandNew12345' })).status, 200);
  assert.equal((await call('x', 'POST', '/api/auth/reset', { token: raw, password: 'Another12345' })).status, 400); // one-time
  assert.equal((await call('R', 'GET', '/api/auth/me')).status, 401);                       // old session revoked
  assert.equal((await call('x', 'POST', '/api/auth/login', { email, password: 'OldPass12345' })).status, 401);
  assert.equal((await call('R', 'POST', '/api/auth/login', { email, password: 'BrandNew12345' })).status, 200);
  await sql('DELETE FROM users WHERE id = ?', [u.id]);
});

let txId;
test('transactions CRUD + dashboard numbers', T, async () => {
  const mk = (type, category, amount, d) => call('A', 'POST', '/api/transactions', { type, category, amount, transaction_date: d, description: 'test' });
  const first = await mk('income', 'Salary', 1000, '2026-11-01');
  assert.equal(first.status, 201);
  txId = first.json.data.id;
  await mk('expense', 'Food', 250.5, '2026-11-02');
  const s = await call('A', 'GET', '/api/dashboard/summary?month=2026-11');
  assert.equal(s.json.data.income, 1000);
  assert.equal(s.json.data.expense, 250.5);
  assert.equal(s.json.data.savings, 749.5);
  assert.equal(s.json.data.savingsRate, 74.9);
  const upd = await call('A', 'PUT', `/api/transactions/${txId}`, { type: 'income', category: 'Salary', amount: 1200, transaction_date: '2026-11-01' });
  assert.equal(upd.status, 200);
  const list = await call('A', 'GET', '/api/transactions?from=2026-11-01&to=2026-11-30&type=expense');
  assert.equal(list.json.data.total, 1);
});

test('USER ISOLATION: Bob cannot read, edit or delete Alice\'s data', T, async () => {
  const bobList = await call('B', 'GET', '/api/transactions');
  assert.equal(bobList.json.data.total, 0);
  assert.equal((await call('B', 'PUT', `/api/transactions/${txId}`, { type: 'income', category: 'Salary', amount: 1, transaction_date: '2026-11-01' })).status, 404);
  assert.equal((await call('B', 'DELETE', `/api/transactions/${txId}`)).status, 404);
  const bobSummary = await call('B', 'GET', '/api/dashboard/summary?month=2026-11');
  assert.equal(bobSummary.json.data.income, 0);
  // still intact for Alice
  assert.equal((await call('A', 'GET', '/api/transactions')).json.data.total, 2);
});

test('unauthenticated requests are rejected; CSRF header required', T, async () => {
  assert.equal((await call('nobody', 'GET', '/api/transactions')).status, 401);
  const res = await fetch(`${base}/api/transactions`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: jar.A }, body: '{}' });
  assert.equal(res.status, 403);
});

test('budgets: create, duplicate blocked, progress and warning status', T, async () => {
  assert.equal((await call('A', 'POST', '/api/budgets', { category: 'Food', amount: 300, month: 11, year: 2026 })).status, 201);
  assert.equal((await call('A', 'POST', '/api/budgets', { category: 'Food', amount: 400, month: 11, year: 2026 })).status, 409);
  const b = await call('A', 'GET', '/api/budgets?month=11&year=2026');
  assert.equal(b.json.data[0].status, 'warning'); // 250.5 / 300 = 83.5%
  assert.equal(b.json.data[0].remaining, 49.5);
});

test('CSV: preview flags duplicates/invalid rows; import skips them; export round-trips', T, async () => {
  const csv = 'date,type,category,amount,description,payment_method\n2026-11-02,expense,food,250.50,test,upi\n2026-11-03,expense,Transport,80,Metro,cash\n2026-11-04,expense,Nope,10,bad,cash\n';
  const p = await call('A', 'POST', '/api/import/preview', { csv });
  assert.deepEqual(p.json.data.counts, { valid: 1, invalid: 1, duplicate: 1 });
  const imp = await call('A', 'POST', '/api/import/transactions', { rows: p.json.data.rows.map((r) => r.data) });
  assert.equal(imp.json.data.imported, 1);
  const exp = await fetch(`${base}/api/export/transactions`, { headers: { cookie: jar.A } });
  assert.match(await exp.text(), /Metro/);
});

test('AI without a key reports clearly instead of faking an answer', T, async () => {
  if (process.env.AI_API_KEY) return;
  const r = await call('A', 'POST', '/api/ai/chat', { message: 'Where did my money go?' });
  assert.equal(r.status, 503);
  assert.equal(r.json.error.code, 'AI_NOT_CONFIGURED');
});

test('login lockout after 5 wrong passwords', T, async () => {
  const email = `lock${stamp}@test.dev`;
  await call('L', 'POST', '/api/auth/register', { name: 'Lock Test', email, password: 'LockPass1234' });
  let last;
  for (let i = 0; i < 5; i++) last = await call('x', 'POST', '/api/auth/login', { email, password: 'WrongPass999' });
  assert.equal(last.status, 401);
  assert.equal((await call('x', 'POST', '/api/auth/login', { email, password: 'LockPass1234' })).status, 423); // even the right password is blocked while locked
});

test('2FA: setup, enable, login needs the code, replay + wrong code rejected, backup code works once', T, async () => {
  const { totpAt } = await import('../src/utils/totp.js');
  const email = `tfa${stamp}@test.dev`; const pw = 'TwoFactor1234';
  await call('F', 'POST', '/api/auth/register', { name: 'Two Factor', email, password: pw });
  await markVerified(email);
  const setup = await call('F', 'POST', '/api/auth/2fa/setup');
  assert.equal(setup.status, 200);
  const secret = setup.json.data.secret;
  assert.equal((await call('F', 'POST', '/api/auth/2fa/enable', { code: '000000' })).status, 400);
  const en = await call('F', 'POST', '/api/auth/2fa/enable', { code: totpAt(secret) });
  assert.equal(en.status, 200);
  const backup = en.json.data.backupCodes;
  assert.equal(backup.length, 8);

  const login = await call('G', 'POST', '/api/auth/login', { email, password: pw });
  assert.equal(login.json.data.mfaRequired, true);
  assert.equal((await call('G', 'GET', '/api/auth/me')).status, 401);            // password alone gives NO session
  const mfaToken = login.json.data.mfaToken;
  assert.equal((await call('G', 'POST', '/api/auth/login/2fa', { mfaToken, code: '123456' })).status, 401);
  assert.equal((await call('G', 'POST', '/api/auth/login/2fa', { mfaToken, code: backup[0] })).status, 200);
  assert.equal((await call('G', 'GET', '/api/auth/me')).status, 200);
  const login2 = await call('H', 'POST', '/api/auth/login', { email, password: pw });
  assert.equal((await call('H', 'POST', '/api/auth/login/2fa', { mfaToken: login2.json.data.mfaToken, code: backup[0] })).status, 401); // backup code is single use
  await sql('DELETE FROM users WHERE email = ?', [email]);
});

test('ADMIN: invisible to normal users, needs 2FA session, cannot be self-granted, actions are audited', T, async () => {
  const { totpAt } = await import('../src/utils/totp.js');
  // a normal user probes every admin route -> 404 (route "does not exist")
  for (const path of ['/api/admin/stats', '/api/admin/users', '/api/admin/audit']) assert.equal((await call('A', 'GET', path)).status, 404);
  assert.equal((await call('A', 'POST', '/api/admin/users/1/disable')).status, 404);
  // cannot self-promote through any API: there is no such route, and body fields are ignored
  await call('A', 'PUT', '/api/auth/me', { is_admin: 1 });
  assert.equal((await call('A', 'GET', '/api/admin/stats')).status, 404);

  const email = `adm${stamp}@test.dev`; const pw = 'AdminPass12345';
  await call('M', 'POST', '/api/auth/register', { name: 'Admin Test', email, password: pw });
  await markVerified(email);
  await sql('UPDATE users SET is_admin = 1 WHERE email = ?', [email]);           // what `npm run make-admin` does
  assert.equal((await call('M', 'GET', '/api/admin/stats')).json.error.code, 'ADMIN_2FA_REQUIRED'); // admin without 2FA is refused
  const secret = (await call('M', 'POST', '/api/auth/2fa/setup')).json.data.secret;
  await call('M', 'POST', '/api/auth/2fa/enable', { code: totpAt(secret) });
  assert.equal((await call('M', 'GET', '/api/admin/stats')).status, 200);        // session that enabled 2FA counts
  assert.equal((await call('M', 'POST', '/api/auth/2fa/disable', { password: pw, code: totpAt(secret, Date.now() + 30000) })).status, 403); // admins cannot turn 2FA off

  const users = await call('M', 'GET', '/api/admin/users?q=Alice');
  assert.equal(users.status, 200);
  assert.ok(!JSON.stringify(users.json).includes('Salary'));                      // no financial data in admin responses
  const [alice] = await sql('SELECT id FROM users WHERE email = ?', [A.email]);
  assert.equal((await call('M', 'POST', `/api/admin/users/${alice.id}/disable`)).status, 200);
  assert.equal((await call('A', 'GET', '/api/transactions')).status, 401);       // disabled user's session ends immediately
  assert.equal((await call('x', 'POST', '/api/auth/login', { email: A.email, password: A.password })).json.error.code, 'ACCOUNT_DISABLED');
  assert.equal((await call('M', 'POST', `/api/admin/users/${alice.id}/enable`)).status, 200);
  const [self] = await sql('SELECT id FROM users WHERE email = ?', [email]);
  assert.equal((await call('M', 'POST', `/api/admin/users/${self.id}/disable`)).status, 403); // cannot act on self
  const audit = await call('M', 'GET', '/api/admin/audit');
  assert.ok(audit.json.data.some((r) => r.action === 'disable_user' && r.targetEmail === A.email));

  // an admin who signs in WITHOUT the 2FA step never gets a session at all
  const l = await call('N', 'POST', '/api/auth/login', { email, password: pw });
  assert.equal(l.json.data.mfaRequired, true);
  assert.equal((await call('N', 'GET', '/api/admin/stats')).status, 401);
  await sql('DELETE FROM users WHERE email = ?', [email]);
});

test('teardown', T, async () => {
  const { getPool } = await import('../src/config/db.js');
  await getPool().query('DELETE FROM users WHERE email IN (?,?,?)', [A.email, B.email, `lock${stamp}@test.dev`]);
  await new Promise((r) => server.close(r));
  await getPool().end();
});
