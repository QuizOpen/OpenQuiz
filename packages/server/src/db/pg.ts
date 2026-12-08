import pg from 'pg';
import type { Db, Queryable } from './types';

// Zeitstempel als Date, bigint als Zahl; so verhalten sich pg und PGlite gleich.
pg.types.setTypeParser(20, (v) => Number(v));

/**
 * Gleichzeitige Verbindungen zur Datenbank. Jede Anfrage hält während ihrer Abfragen oder ihrer Transaktion
 * eine; mit dem Standard von `pg` (10) stauen sich Anfragen schon bei mäßiger Last. Postgres erlaubt
 * standardmäßig 100 Verbindungen, das lässt Platz für Sicherung, psql und eine zweite Instanz.
 */
export const DEFAULT_POOL_SIZE = 20;

export function createPgDb(connectionString: string, opts: { maxConnections?: number } = {}): Db {
  const pool = new pg.Pool({ connectionString, max: opts.maxConnections ?? DEFAULT_POOL_SIZE });
  const wrap = (client: pg.Pool | pg.PoolClient): Queryable => ({
    async query(sql, params) {
      const res = await client.query(sql, params as unknown[]);
      return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
    },
    async exec(sql) {
      await client.query(sql);
    },
  });
  return {
    ...wrap(pool),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(wrap(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}
