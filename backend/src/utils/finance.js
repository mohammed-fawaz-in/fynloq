// Pure helpers (no DB) so critical calculations are unit-testable.

/** Convert a DECIMAL string/number to integer paise to avoid float drift. */
export const toPaise = (v) => Math.round(Number(v) * 100);
export const fromPaise = (p) => Math.round(p) / 100;

export const pad = (n) => String(n).padStart(2, '0');

/** '2026-11' -> { from:'2026-11-01', to:'2026-11-30', year:2026, month:11 } */
export function monthRange(ym) {
  const m = /^(\d{4})-(\d{2})$/.exec(ym || '');
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(last)}`, year, month };
}

export const currentYm = (now = new Date()) => `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}`;

export function addMonths(ym, delta) {
  const r = monthRange(ym);
  const d = new Date(Date.UTC(r.year, r.month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export const isIsoDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

const dayMs = 86400000;
/** The period of equal length immediately before [from, to]. */
export function previousPeriod(from, to) {
  const f = new Date(`${from}T00:00:00Z`).getTime();
  const t = new Date(`${to}T00:00:00Z`).getTime();
  const days = Math.round((t - f) / dayMs) + 1;
  const prevTo = new Date(f - dayMs);
  const prevFrom = new Date(f - days * dayMs);
  return { from: prevFrom.toISOString().slice(0, 10), to: prevTo.toISOString().slice(0, 10) };
}

/** Totals in paise -> display numbers. savingsRate is a % of income (0 when no income). */
export function computeTotals(incomePaise, expensePaise) {
  const savings = incomePaise - expensePaise;
  const savingsRate = incomePaise > 0 ? Math.round((savings / incomePaise) * 1000) / 10 : 0;
  return { income: fromPaise(incomePaise), expense: fromPaise(expensePaise), savings: fromPaise(savings), savingsRate };
}

/** % change from prev to cur. null when there is no baseline. */
export function pctChange(cur, prev) {
  if (!prev) return null;
  return Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
}

export function budgetStatus(spentPaise, budgetPaise) {
  const percent = budgetPaise > 0 ? Math.round((spentPaise / budgetPaise) * 1000) / 10 : 0;
  const status = spentPaise > budgetPaise ? 'exceeded' : percent >= 80 ? 'warning' : 'ok';
  return { percent, status, remaining: fromPaise(budgetPaise - spentPaise) };
}

/** CSV cell escaping + spreadsheet formula-injection guard. */
export function csvCell(value) {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
