import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/db.js';
import { asyncHandler, conflict, notFound } from '../utils/errors.js';
import { parse, budgetCreateSchema, budgetUpdateSchema, idParam } from '../utils/validators.js';
import { budgetsWithProgress } from '../services/analytics.js';

const router = Router();
const q = z.object({ month: z.coerce.number().int().min(1).max(12).default(new Date().getUTCMonth() + 1), year: z.coerce.number().int().min(2000).max(2100).default(new Date().getUTCFullYear()) });

router.get('/', asyncHandler(async (req, res) => {
  const { month, year } = parse(q, req.query);
  res.json({ ok: true, data: await budgetsWithProgress(req.user.id, year, month) });
}));

router.post('/', asyncHandler(async (req, res) => {
  const b = parse(budgetCreateSchema, req.body);
  try {
    const r = await query('INSERT INTO budgets (user_id, category, amount, month, year) VALUES (?,?,?,?,?)',
      [req.user.id, b.category, b.amount.toFixed(2), b.month, b.year]);
    res.status(201).json({ ok: true, data: { id: r.insertId } });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw conflict('A budget for this category and month already exists', 'BUDGET_EXISTS');
    throw e;
  }
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = parse(idParam, req.params.id);
  const { amount } = parse(budgetUpdateSchema, req.body);
  const r = await query('UPDATE budgets SET amount = ? WHERE id = ? AND user_id = ?', [amount.toFixed(2), id, req.user.id]);
  if (!r.affectedRows) throw notFound('Budget not found');
  res.json({ ok: true });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = parse(idParam, req.params.id);
  const r = await query('DELETE FROM budgets WHERE id = ? AND user_id = ?', [id, req.user.id]);
  if (!r.affectedRows) throw notFound('Budget not found');
  res.json({ ok: true });
}));

export default router;
