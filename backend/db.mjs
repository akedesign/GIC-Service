import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';
let pool;
export function db() {
  if (!pool) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
    pool = new pg.Pool({connectionString:process.env.DATABASE_URL, max:4, idleTimeoutMillis:5000, connectionTimeoutMillis:15000});
    attachDatabasePool(pool);
  }
  return pool;
}
export async function transaction(fn) {
  const c = await db().connect();
  try { await c.query('BEGIN'); await c.query("SELECT pg_advisory_xact_lock(78432910)"); const result=await fn(c); await c.query('COMMIT'); return result; }
  catch(e) { await c.query('ROLLBACK'); throw e; }
  finally { c.release(); }
}
