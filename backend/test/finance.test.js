import test from 'node:test';
import assert from 'node:assert/strict';
import { toPaise, fromPaise, monthRange, addMonths, previousPeriod, computeTotals, pctChange, budgetStatus, csvCell, isIsoDate } from '../src/utils/finance.js';
import { transactionSchema, registerSchema, budgetCreateSchema } from '../src/utils/validators.js';

test('money uses integer paise (no float drift)', () => {
  assert.equal(toPaise('0.1') + toPaise('0.2'), 30);
  assert.equal(fromPaise(toPaise('1234.56')), 1234.56);
});

test('monthRange handles month lengths and leap years', () => {
  assert.deepEqual(monthRange('2026-11'), { from: '2026-11-01', to: '2026-11-30', year: 2026, month: 11 });
  assert.equal(monthRange('2028-02').to, '2028-02-29');
  assert.equal(monthRange('2027-02').to, '2027-02-28');
  assert.equal(monthRange('2026-13'), null);
  assert.equal(monthRange('bad'), null);
});

test('addMonths crosses year boundaries', () => {
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(addMonths('2026-11', 3), '2027-02');
});

test('previousPeriod is the same length, directly before', () => {
  assert.deepEqual(previousPeriod('2026-11-01', '2026-11-30'), { from: '2026-10-02', to: '2026-10-31' });
  assert.deepEqual(previousPeriod('2026-11-10', '2026-11-16'), { from: '2026-11-03', to: '2026-11-09' });
});

test('totals, savings rate and percent change', () => {
  const t = computeTotals(5000000, 3500000);
  assert.deepEqual(t, { income: 50000, expense: 35000, savings: 15000, savingsRate: 30 });
  assert.equal(computeTotals(0, 100).savingsRate, 0);
  assert.equal(pctChange(120, 100), 20);
  assert.equal(pctChange(50, 0), null);
});

test('budget status: ok / warning at 80% / exceeded', () => {
  assert.equal(budgetStatus(7900, 10000).status, 'ok');
  assert.equal(budgetStatus(8000, 10000).status, 'warning');
  assert.equal(budgetStatus(10000, 10000).status, 'warning');
  assert.equal(budgetStatus(10001, 10000).status, 'exceeded');
  assert.equal(budgetStatus(12000, 10000).remaining, -20);
});

test('CSV cells are escaped and formula-injection is neutralised', () => {
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(csvCell('-500'), '-500'); // plain numbers stay numbers
});

test('date validation rejects impossible dates', () => {
  assert.equal(isIsoDate('2026-02-30'), false);
  assert.equal(isIsoDate('2026-11-24'), true);
});

test('transaction validation: category must match type, amount positive, 2 decimals', () => {
  const ok = { type: 'expense', category: 'Food', amount: '120.50', transaction_date: '2026-11-01' };
  assert.equal(transactionSchema.safeParse(ok).success, true);
  assert.equal(transactionSchema.safeParse({ ...ok, category: 'Salary' }).success, false);
  assert.equal(transactionSchema.safeParse({ ...ok, amount: -5 }).success, false);
  assert.equal(transactionSchema.safeParse({ ...ok, amount: 1.234 }).success, false);
  assert.equal(transactionSchema.safeParse({ ...ok, transaction_date: '01/11/2026' }).success, false);
  assert.equal(transactionSchema.safeParse({ ...ok, user_id: 999 }).data.user_id, undefined); // client-sent user_id is dropped
});

test('registration requires a strong password; budget category validated', () => {
  const base = { name: 'Asha', email: 'ASHA@Example.com' };
  assert.equal(registerSchema.safeParse({ ...base, password: 'short1A' }).success, false);
  assert.equal(registerSchema.safeParse({ ...base, password: 'alllowercase123' }).success, false);
  const good = registerSchema.safeParse({ ...base, password: 'GoodPass123' });
  assert.equal(good.success, true);
  assert.equal(good.data.email, 'asha@example.com');
  assert.equal(budgetCreateSchema.safeParse({ category: 'overall', amount: 1000, month: 11, year: 2026 }).success, true);
  assert.equal(budgetCreateSchema.safeParse({ category: 'Salary', amount: 1000, month: 11, year: 2026 }).success, false);
});
