import { query } from '../config/db.js';
import { OVERALL_BUDGET } from '../utils/constants.js';
import { addMonths, budgetStatus, computeTotals, fromPaise, monthRange, pctChange, previousPeriod, toPaise } from '../utils/finance.js';

/** Income/expense totals for a date range, as integer paise. */
export async function totalsBetween(userId, from, to) {
  const rows = await query(
    `SELECT type, COALESCE(SUM(amount),0) AS total FROM transactions
      WHERE user_id = ? AND transaction_date BETWEEN ? AND ? GROUP BY type`, [userId, from, to]);
  let income = 0; let expense = 0;
  for (const r of rows) { if (r.type === 'income') income = toPaise(r.total); else expense = toPaise(r.total); }
  return { incomePaise: income, expensePaise: expense };
}

export async function balanceAllTime(userId) {
  const rows = await query('SELECT type, COALESCE(SUM(amount),0) AS total FROM transactions WHERE user_id = ? GROUP BY type', [userId]);
  let inc = 0; let exp = 0;
  for (const r of rows) { if (r.type === 'income') inc = toPaise(r.total); else exp = toPaise(r.total); }
  return fromPaise(inc - exp);
}

export async function expenseByCategory(userId, from, to) {
  const rows = await query(
    `SELECT category, SUM(amount) AS total FROM transactions
      WHERE user_id = ? AND type = 'expense' AND transaction_date BETWEEN ? AND ?
      GROUP BY category ORDER BY total DESC`, [userId, from, to]);
  const sum = rows.reduce((a, r) => a + toPaise(r.total), 0);
  return rows.map((r) => ({
    category: r.category,
    total: Number(r.total),
    share: sum ? Math.round((toPaise(r.total) / sum) * 1000) / 10 : 0,
  }));
}

export async function monthlyTrends(userId, endYm, months) {
  const startYm = addMonths(endYm, -(months - 1));
  const from = monthRange(startYm).from;
  const to = monthRange(endYm).to;
  const rows = await query(
    `SELECT DATE_FORMAT(transaction_date, '%Y-%m') AS ym, type, SUM(amount) AS total
       FROM transactions WHERE user_id = ? AND transaction_date BETWEEN ? AND ?
      GROUP BY ym, type`, [userId, from, to]);
  const map = new Map();
  for (let i = 0; i < months; i++) map.set(addMonths(startYm, i), { month: addMonths(startYm, i), income: 0, expense: 0 });
  for (const r of rows) {
    const m = map.get(r.ym);
    if (m) m[r.type] = Number(r.total);
  }
  return [...map.values()].map((m) => ({ ...m, savings: fromPaise(toPaise(m.income) - toPaise(m.expense)) }));
}

/** Budgets for a month with spend, remaining %, status. */
export async function budgetsWithProgress(userId, year, month) {
  const { from, to } = monthRange(`${year}-${String(month).padStart(2, '0')}`);
  const [budgets, spent] = await Promise.all([
    query('SELECT id, category, amount, month, year FROM budgets WHERE user_id = ? AND year = ? AND month = ? ORDER BY category', [userId, year, month]),
    expenseByCategory(userId, from, to),
  ]);
  const byCat = new Map(spent.map((s) => [s.category, toPaise(s.total)]));
  const totalSpent = spent.reduce((a, s) => a + toPaise(s.total), 0);
  return budgets.map((b) => {
    const spentPaise = b.category === OVERALL_BUDGET ? totalSpent : byCat.get(b.category) || 0;
    const st = budgetStatus(spentPaise, toPaise(b.amount));
    return { id: b.id, category: b.category, amount: Number(b.amount), month: b.month, year: b.year, spent: fromPaise(spentPaise), ...st };
  });
}

export async function periodSummary(userId, from, to) {
  const prev = previousPeriod(from, to);
  const [cur, pre, balance, recent, categories, prevCategories] = await Promise.all([
    totalsBetween(userId, from, to),
    totalsBetween(userId, prev.from, prev.to),
    balanceAllTime(userId),
    query(`SELECT id, type, category, amount, description, transaction_date, payment_method FROM transactions
            WHERE user_id = ? AND transaction_date BETWEEN ? AND ? ORDER BY transaction_date DESC, id DESC LIMIT 6`, [userId, from, to]),
    expenseByCategory(userId, from, to),
    expenseByCategory(userId, prev.from, prev.to),
  ]);
  const c = computeTotals(cur.incomePaise, cur.expensePaise);
  const p = computeTotals(pre.incomePaise, pre.expensePaise);
  return {
    period: { from, to }, previousPeriod: prev, balance,
    ...c,
    previous: p,
    changes: { income: pctChange(c.income, p.income), expense: pctChange(c.expense, p.expense), savings: pctChange(c.savings, p.savings) },
    recent, categories, previousCategories: prevCategories,
  };
}

/** Deterministic, rule-based alerts computed from real numbers (no LLM involved). */
export function buildAlerts(summary, budgets) {
  const alerts = [];
  for (const b of budgets) {
    const label = b.category === OVERALL_BUDGET ? 'Overall budget' : `${b.category} budget`;
    if (b.status === 'exceeded') alerts.push({ level: 'danger', text: `${label} exceeded by ₹${Math.abs(b.remaining).toLocaleString('en-IN')}.` });
    else if (b.status === 'warning') alerts.push({ level: 'warning', text: `${label} is ${b.percent}% used.` });
  }
  const prevByCat = new Map(summary.previousCategories.map((c) => [c.category, c.total]));
  for (const c of summary.categories.slice(0, 5)) {
    const before = prevByCat.get(c.category);
    const ch = before ? pctChange(c.total, before) : null;
    if (ch !== null && ch >= 25 && c.total - before >= 500) alerts.push({ level: 'info', text: `${c.category} spending is up ${ch}% compared with the previous period.` });
  }
  if (summary.income > 0 && summary.savingsRate < 10) alerts.push({ level: 'warning', text: `Savings rate is ${summary.savingsRate}% this period.` });
  return alerts.slice(0, 5);
}
