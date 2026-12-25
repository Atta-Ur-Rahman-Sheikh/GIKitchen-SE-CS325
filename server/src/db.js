import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';
import { config } from './config.js';

// Return DATE columns as 'YYYY-MM-DD' strings and NUMERIC as numbers, which is what the client expects.
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, (v) => parseFloat(v));

// On Node one pool serves every request. On Cloudflare Workers a connection can't outlive the request
// that opened it, so each request gets its own small pool (see requestDb below).
const scoped = new AsyncLocalStorage();
let shared;

export function getPool() {
  return scoped.getStore() || (shared ??= new pg.Pool({ connectionString: config.databaseUrl, max: 10 }));
}

/** Runs `fn` with its own database pool, closed afterwards. */
export async function withOwnPool(fn) {
  const p = new pg.Pool({ connectionString: config.databaseUrl, max: 3, connectionTimeoutMillis: 5000 });
  try {
    return await scoped.run(p, fn);
  } finally {
    await p.end().catch(() => {});
  }
}

/** Express middleware: a per-request pool, closed when the response is done. */
export function requestDb(req, res, next) {
  const p = new pg.Pool({ connectionString: config.databaseUrl, max: 3, connectionTimeoutMillis: 5000 });
  let closed = false;
  const close = () => { if (!closed) { closed = true; p.end().catch(() => {}); } };
  res.on('finish', close);
  res.on('close', close);
  scoped.run(p, next);
}

export const query = (text, params) => getPool().query(text, params);

/** Closes the shared pool (tests, scripts). */
export const closeDb = () => (shared ? shared.end().finally(() => { shared = undefined; }) : Promise.resolve());

/** Run `fn(client)` inside a transaction; rolls back if it throws. */
export async function tx(fn) {
  const client = await getPool().connect();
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
