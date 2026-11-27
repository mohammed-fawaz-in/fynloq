import mysql from 'mysql2/promise';
import { env } from './env.js';

let pool;

export function getPool() {
  if (!pool) {
    const ssl = env.dbSsl
      ? { minVersion: 'TLSv1.2', rejectUnauthorized: true, ...(env.dbSslCa ? { ca: env.dbSslCa } : {}) }
      : undefined;
    pool = mysql.createPool({
      host: env.dbHost,
      port: env.dbPort,
      user: env.dbUser,
      password: env.dbPassword,
      database: env.dbName,
      ssl,
      waitForConnections: true,
      connectionLimit: env.dbPoolSize,
      dateStrings: true, // DATE/DATETIME come back as strings, no timezone surprises
      timezone: 'Z',
      decimalNumbers: false, // DECIMAL stays a string -> no float drift
      multipleStatements: false,
    });
  }
  return pool;
}

/** Parameterised query. Always pass user input through `params`, never by string concatenation. */
export async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

export async function withTransaction(fn) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn({
      query: async (sql, params = []) => (await conn.execute(sql, params))[0],
    });
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
