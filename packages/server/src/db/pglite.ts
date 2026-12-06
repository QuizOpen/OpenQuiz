import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import type { Db, Queryable } from './types';

/** In-Process-Postgres für Tests: kein Docker, keine Installation nötig. */
export async function createPgliteDb(): Promise<Db> {
  const lite = await PGlite.create({ extensions: { citext } });
  const wrap = (client: Pick<PGlite, 'query' | 'exec'>): Queryable => ({
    async query(sql, params) {
      const res = await client.query(sql, params as unknown[]);
      return { rows: res.rows as any[], rowCount: Math.max(res.affectedRows ?? 0, res.rows.length) };
    },
    async exec(sql) {
      await client.exec(sql);
    },
  });
  return {
    ...wrap(lite),
    async transaction(fn) {
      return lite.transaction((tx) => fn(wrap(tx)));
    },
    async close() {
      await lite.close();
    },
  };
}
