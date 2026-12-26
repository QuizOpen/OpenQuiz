import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS_DIR, createDbBefore } from './helpers';

const MIGRATION = '0056_drop_unverified_status.sql';

describe('Migration 0056 (Status „ungeprüft“ entfällt)', () => {
  it('entfernt ungeprüfte Fragen und lässt die anderen Status stehen', async () => {
    const db = await createDbBefore(MIGRATION);
    for (const status of ['unverified', 'pending', 'approved', 'locked', 'removed']) {
      await db.query("INSERT INTO questions (category_id, language, status, origin) VALUES ('geografie', 'de', $1, 'import')", [status]);
    }

    await db.transaction((tx) => tx.exec(readFileSync(join(MIGRATIONS_DIR, MIGRATION), 'utf8')));

    const { rows } = await db.query<{ status: string; n: number }>(
      'SELECT status::text AS status, count(*)::int AS n FROM questions GROUP BY 1 ORDER BY 1',
    );
    await db.close();
    expect(rows).toEqual([
      { status: 'approved', n: 1 },
      { status: 'locked', n: 1 },
      { status: 'pending', n: 1 },
      { status: 'removed', n: 2 },
    ]);
  });
});
