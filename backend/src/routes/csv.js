import { Router } from 'express';
import { parse as parseCsv } from 'csv-parse/sync';
import { z } from 'zod';
import { query } from '../config/db.js';
import { asyncHandler, badRequest } from '../utils/errors.js';
import { parse, transactionSchema } from '../utils/validators.js';
import { csvCell } from '../utils/finance.js';

export const importRouter = Router();
export const exportRouter = Router();

const MAX_ROWS = 2000;
const HEADERS = ['date', 'type', 'category', 'amount', 'description', 'payment_method'];
const key = (t) => `${t.transaction_date}|${t.type}|${t.category}|${Number(t.amount).toFixed(2)}|${(t.description || '').toLowerCase()}`;
const norm = (s) => String(s ?? '').trim();
const titleCase = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

function rowToTransaction(r) {
  const type = norm(r.type).toLowerCase();
  let category = norm(r.category);
  // Accept any casing for categories: "food" -> "Food", "other income" -> "Other income"
  category = titleCase(category);
  return {
    type,
    category,
    amount: norm(r.amount).replace(/,/g, ''),
    description: norm(r.description).slice(0, 255),
    transaction_date: norm(r.date),
    payment_method: norm(r.payment_method).toLowerCase() || 'other',
  };
}

async function existingKeys(userId, rows) {
  const dates = rows.map((r) => r.transaction_date).filter(Boolean).sort();
  if (!dates.length) return new Set();
  const found = await query(
    'SELECT type, category, amount, description, transaction_date FROM transactions WHERE user_id = ? AND transaction_date BETWEEN ? AND ?',
    [userId, dates[0], dates[dates.length - 1]]);
  return new Set(found.map(key));
}

/** Validates and classifies rows: valid | invalid | duplicate. Nothing is written here. */
async function classify(userId, rawRows) {
  const seen = await existingKeys(userId, rawRows.map(rowToTransaction));
  return rawRows.map((raw, i) => {
    const candidate = rowToTransaction(raw);
    const r = transactionSchema.safeParse(candidate);
    if (!r.success) {
      return { line: i + 2, status: 'invalid', data: candidate, errors: r.error.issues.map((x) => `${x.path.join('.') || 'row'}: ${x.message}`) };
    }
    const data = { ...r.data, amount: r.data.amount.toFixed(2) };
    const k = key(data);
    if (seen.has(k)) return { line: i + 2, status: 'duplicate', data, errors: ['Looks identical to an existing (or earlier) transaction'] };
    seen.add(k);
    return { line: i + 2, status: 'valid', data, errors: [] };
  });
}

importRouter.post('/preview', asyncHandler(async (req, res) => {
  const { csv } = parse(z.object({ csv: z.string().min(1).max(1_000_000) }), req.body);
  let records;
  try {
    records = parseCsv(csv, { columns: (h) => h.map((x) => x.trim().toLowerCase()), skip_empty_lines: true, trim: true, bom: true, relax_column_count: false });
  } catch {
    throw badRequest('Could not read this CSV. Check commas and quotes.', 'BAD_CSV');
  }
  if (!records.length) throw badRequest('The CSV has no data rows.', 'BAD_CSV');
  if (records.length > MAX_ROWS) throw badRequest(`Too many rows (max ${MAX_ROWS} per import).`, 'BAD_CSV');
  const keys = Object.keys(records[0]);
  const missing = HEADERS.filter((h) => h !== 'payment_method' && h !== 'description' && !keys.includes(h));
  if (missing.length) throw badRequest(`Missing column(s): ${missing.join(', ')}. Expected: ${HEADERS.join(', ')}`, 'BAD_CSV');
  const rows = await classify(req.user.id, records);
  res.json({ ok: true, data: { rows, counts: { valid: rows.filter((r) => r.status === 'valid').length, invalid: rows.filter((r) => r.status === 'invalid').length, duplicate: rows.filter((r) => r.status === 'duplicate').length } } });
}));

// Body: { rows: [{ date,type,category,amount,description,payment_method, importAnyway? }] — re-validated on the server.
importRouter.post('/transactions', asyncHandler(async (req, res) => {
  const { rows } = parse(z.object({ rows: z.array(z.record(z.any())).min(1).max(MAX_ROWS) }), req.body);
  const raw = rows.map((r) => ({ date: r.transaction_date ?? r.date, type: r.type, category: r.category, amount: r.amount, description: r.description, payment_method: r.payment_method }));
  const classified = await classify(req.user.id, raw);
  const toInsert = classified.filter((c, i) => c.status === 'valid' || (c.status === 'duplicate' && rows[i].importAnyway === true));
  for (let i = 0; i < toInsert.length; i += 200) {
    const chunk = toInsert.slice(i, i + 200);
    const placeholders = chunk.map(() => '(?,?,?,?,?,?,?)').join(',');
    const params = chunk.flatMap(({ data: d }) => [req.user.id, d.type, d.category, d.amount, d.description, d.transaction_date, d.payment_method]);
    await query(`INSERT INTO transactions (user_id, type, category, amount, description, transaction_date, payment_method) VALUES ${placeholders}`, params);
  }
  res.status(201).json({ ok: true, data: { imported: toInsert.length, skipped: classified.length - toInsert.length } });
}));

exportRouter.get('/transactions', asyncHandler(async (req, res) => {
  const rows = await query(
    'SELECT transaction_date, type, category, amount, description, payment_method FROM transactions WHERE user_id = ? ORDER BY transaction_date, id', [req.user.id]);
  const lines = [HEADERS.join(',')];
  for (const r of rows) lines.push([r.transaction_date, r.type, r.category, r.amount, r.description, r.payment_method].map(csvCell).join(','));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="fynloq-transactions.csv"');
  res.send('﻿' + lines.join('\r\n'));
}));
