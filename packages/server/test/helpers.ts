import { fileURLToPath } from 'node:url';
import { authConfig, createMemoryMailer, type AuthDeps } from '../src/auth';
import { createPgDb } from '../src/db/pg';
import { createPgliteDb } from '../src/db/pglite';
import type { Db } from '../src/db/types';
import { migrate } from '../src/db/migrate';
import { seededRng } from '@openquiz/core';

export const MIGRATIONS_DIR = fileURLToPath(new URL('../../db/migrations', import.meta.url));

export const T0 = new Date('2026-01-01T12:00:00Z');

export interface TestEnv {
  deps: AuthDeps;
  mailer: ReturnType<typeof createMemoryMailer>;
  clock: { now: Date; advance(ms: number): void };
}

// Eine Datenbank pro Testdatei; zwischen den Tests werden die Tabellen geleert (viel schneller als neu anlegen).
let sharedDb: Promise<Db> | undefined;

async function getDb(): Promise<Db> {
  sharedDb ??= (async () => {
    // Mit PG_TEST_URL läuft dieselbe Testsuite gegen ein echtes PostgreSQL.
    const url = process.env.PG_TEST_URL;
    const db = url ? createPgDb(url) : await createPgliteDb();
    if (url) await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await migrate(db, MIGRATIONS_DIR);
    return db;
  })();
  const db = await sharedDb;
  const { rows } = await db.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations'",
  );
  await db.exec(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  return db;
}

export async function createTestEnv(): Promise<TestEnv> {
  const db = await getDb();
  const mailer = createMemoryMailer();
  const clock = {
    now: new Date(T0),
    advance(ms: number) {
      this.now = new Date(this.now.getTime() + ms);
    },
  };
  const deps: AuthDeps = {
    db,
    mailer,
    config: authConfig({ baseUrl: 'https://quiz.example', secret: 'test-secret-0123456789' }),
    now: () => clock.now,
    rng: seededRng(1),
  };
  return { deps, mailer, clock };
}

/** Liest Link-Token und Code aus der letzten E-Mail. */
export function lastLogin(mailer: ReturnType<typeof createMemoryMailer>): { token: string; code: string; to: string } {
  const mail = mailer.outbox.at(-1);
  if (!mail) throw new Error('keine E-Mail gesendet');
  const token = /token=([^\s]+)/.exec(mail.text)?.[1];
  const code = /\n(\d{6})\n/.exec(mail.text)?.[1];
  if (!token || !code) throw new Error('Link oder Code fehlt in der E-Mail');
  return { token: decodeURIComponent(token), code, to: mail.to };
}
