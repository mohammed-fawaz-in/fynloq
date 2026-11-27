import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, badRequest } from '../utils/errors.js';
import { parse } from '../utils/validators.js';
import { isIsoDate, monthRange, currentYm, previousPeriod } from '../utils/finance.js';
import { periodSummary, expenseByCategory, monthlyTrends, budgetsWithProgress, buildAlerts } from '../services/analytics.js';

const router = Router();

const periodQuery = z.object({
  month: z.string().optional(),
  from: z.string().refine(isIsoDate).optional(),
  to: z.string().refine(isIsoDate).optional(),
});

function resolvePeriod(q) {
  const p = parse(periodQuery, q);
  if (p.from && p.to) {
    if (p.from > p.to) throw badRequest('"from" must be before "to"');
    const days = (new Date(p.to) - new Date(p.from)) / 86400000;
    if (days > 800) throw badRequest('Range too large (max ~2 years)');
    return { from: p.from, to: p.to, ym: p.from.slice(0, 7) };
  }
  const ym = p.month || currentYm();
  const r = monthRange(ym);
  if (!r) throw badRequest('month must be YYYY-MM');
  return { from: r.from, to: r.to, ym };
}

router.get('/summary', asyncHandler(async (req, res) => {
  const { from, to, ym } = resolvePeriod(req.query);
  const summary = await periodSummary(req.user.id, from, to);
  const mr = monthRange(ym);
  const budgets = await budgetsWithProgress(req.user.id, mr.year, mr.month);
  res.json({ ok: true, data: { ...summary, budgets, alerts: buildAlerts(summary, budgets) } });
}));

router.get('/trends', asyncHandler(async (req, res) => {
  const q = parse(z.object({ months: z.coerce.number().int().min(2).max(24).default(6), end: z.string().optional() }), req.query);
  const end = q.end || currentYm();
  if (!monthRange(end)) throw badRequest('end must be YYYY-MM');
  res.json({ ok: true, data: await monthlyTrends(req.user.id, end, q.months) });
}));

router.get('/categories', asyncHandler(async (req, res) => {
  const { from, to } = resolvePeriod(req.query);
  const prev = previousPeriod(from, to);
  const [current, previous] = await Promise.all([
    expenseByCategory(req.user.id, from, to),
    expenseByCategory(req.user.id, prev.from, prev.to),
  ]);
  res.json({ ok: true, data: { period: { from, to }, current, previous } });
}));

export default router;
