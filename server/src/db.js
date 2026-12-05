import pg from 'pg';
import { config } from './config.js';

// Return DATE columns as 'YYYY-MM-DD' strings and NUMERIC as numbers, which is what the client expects.
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, (v) => parseFloat(v));

// Dates ("today", review dates) follow campus time, not UTC.
export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10, options: '-c timezone=Asia/Karachi' });

export const query = (text, params) => pool.query(text, params);

/** Run `fn(client)` inside a transaction; rolls back if it throws. */
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
