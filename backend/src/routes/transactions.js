import { Router } from 'express';
import { query } from '../config/db.js';
import { asyncHandler, notFound } from '../utils/errors.js';
import { parse, transactionSchema, listQuerySchema, idParam } from '../utils/validators.js';

const router = Router();
const COLS = 'id, type, category, amount, description, transaction_date, payment_method, created_at';
const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// Every query below has "user_id = ?" bound to req.user.id (from the verified token).
router.get('/', asyncHandler(async (req, res) => {
  const f = parse(listQuerySchema, req.query);
  const where = ['user_id = ?'];
  const params = [req.user.id];
  if (f.type) { where.push('type = ?'); params.push(f.type); }
  if (f.category) { where.push('category = ?'); params.push(f.category); }
  if (f.from) { where.push('transaction_date >= ?'); params.push(f.from); }
  if (f.to) { where.push('transaction_date <= ?'); params.push(f.to); }
  if (f.q) { where.push('(description LIKE ? OR category LIKE ?)'); const l = `%${escapeLike(f.q)}%`; params.push(l, l); }
  const w = where.join(' AND ');
  const limit = Number(f.pageSize);
  const offset = (Number(f.page) - 1) * limit;
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM transactions WHERE ${w}`, params);
  const items = await query(`SELECT ${COLS} FROM transactions WHERE ${w} ORDER BY transaction_date DESC, id DESC LIMIT ${limit} OFFSET ${offset}`, params);
  res.json({ ok: true, data: { items, total: Number(total), page: f.page, pageSize: limit } });
}));

router.post('/', asyncHandler(async (req, res) => {
  const t = parse(transactionSchema, req.body);
  const r = await query(
    'INSERT INTO transactions (user_id, type, category, amount, description, transaction_date, payment_method) VALUES (?,?,?,?,?,?,?)',
    [req.user.id, t.type, t.category, t.amount.toFixed(2), t.description, t.transaction_date, t.payment_method],
  );
  const [row] = await query(`SELECT ${COLS} FROM transactions WHERE id = ? AND user_id = ?`, [r.insertId, req.user.id]);
  res.status(201).json({ ok: true, data: row });
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = parse(idParam, req.params.id);
  const t = parse(transactionSchema, req.body);
  const r = await query(
    'UPDATE transactions SET type=?, category=?, amount=?, description=?, transaction_date=?, payment_method=? WHERE id = ? AND user_id = ?',
    [t.type, t.category, t.amount.toFixed(2), t.description, t.transaction_date, t.payment_method, id, req.user.id],
  );
  if (!r.affectedRows) throw notFound('Transaction not found'); // someone else's id looks exactly like a missing one
  const [row] = await query(`SELECT ${COLS} FROM transactions WHERE id = ? AND user_id = ?`, [id, req.user.id]);
  res.json({ ok: true, data: row });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = parse(idParam, req.params.id);
  const r = await query('DELETE FROM transactions WHERE id = ? AND user_id = ?', [id, req.user.id]);
  if (!r.affectedRows) throw notFound('Transaction not found');
  res.json({ ok: true });
}));

export default router;
