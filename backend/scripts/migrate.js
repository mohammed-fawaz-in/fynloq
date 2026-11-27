// Applies database/schema.sql (idempotent). Usage: npm run migrate
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { getPool } from '../src/config/db.js';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../database/schema.sql');
const sql = readFileSync(file, 'utf8')
  .split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
const statements = sql.split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean);

const pool = getPool();
try {
  for (const s of statements) await pool.query(s);
  console.log(`Schema applied (${statements.length} statements).`);
} catch (e) {
  console.error('Migration failed:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
