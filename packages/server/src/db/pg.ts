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

/** Eine Wartezeit oder Transaktion, die länger dauerte als `slowMs`; `pool` zeigt die Auslastung in dem Moment. */
export interface SlowDbEvent {
  /**
   * `connect`: so lange wartete die Transaktion auf eine freie Verbindung (Pool voll). `transaction`: so lange lief sie.
   * `query`: so lange brauchte eine Einzelabfrage außerhalb einer Transaktion, samt Warten auf eine Verbindung.
   */
  kind: 'connect' | 'transaction' | 'query';
  ms: number;
  /** Nur bei `query`: Anfang des SQL-Texts (ohne Parameter, also ohne Spielerdaten). */
  sql?: string;
  pool: { total: number; idle: number; waiting: number };
}

export interface PgOptions {
  maxConnections?: number;
  /** Schwelle in ms, ab der `onSlow` gerufen wird (Standard 1000). */
  slowMs?: number;
  onSlow?: (event: SlowDbEvent) => void;
}

export function createPgDb(connectionString: string, opts: PgOptions = {}): Db {
  const pool = new pg.Pool({ connectionString, max: opts.maxConnections ?? DEFAULT_POOL_SIZE });
  const slowMs = opts.slowMs ?? 1000;
  const report = (kind: SlowDbEvent['kind'], ms: number, sql?: string) => {
    if (ms < slowMs || !opts.onSlow) return;
    const event: SlowDbEvent = { kind, ms: Math.round(ms), pool: { total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount } };
    if (sql) event.sql = sql.replace(/\s+/g, ' ').trim().slice(0, 100);
    opts.onSlow(event);
  };
  const wrap = (client: pg.Pool | pg.PoolClient): Queryable => ({
    async query(sql, params) {
      // In einer Transaktion zählt die Dauer der ganzen Transaktion; nur Einzelabfragen am Pool melden sich selbst.
      const started = performance.now();
      try {
        const res = await client.query(sql, params as unknown[]);
        return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
      } finally {
        if (client === pool) report('query', performance.now() - started, sql);
      }
    },
    async exec(sql) {
      await client.query(sql);
    },
  });
  return {
    ...wrap(pool),
    async transaction(fn) {
      const asked = performance.now();
      const client = await pool.connect();
      const started = performance.now();
      report('connect', started - asked);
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
        report('transaction', performance.now() - started);
      }
    },
    async close() {
      await pool.end();
    },
  };
}
