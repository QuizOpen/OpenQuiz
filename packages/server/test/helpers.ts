import { cp, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { authConfig, createMemoryMailer, type AuthDeps } from '../src/auth';
import { createPgDb } from '../src/db/pg';
import { createPgliteDb } from '../src/db/pglite';
import type { Db } from '../src/db/types';
import { migrate } from '../src/db/migrate';
import { createServices, type Services } from '../src/services';
import { seededRng } from '@openquiz/core';

export const MIGRATIONS_DIR = fileURLToPath(new URL('../../db/migrations', import.meta.url));

export const T0 = new Date('2026-01-01T12:00:00Z');

export interface TestEnv {
  /** Alle Module mit Testuhr und festem Zufall, wie im Server über `createServices` verdrahtet. */
  services: Services;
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
    // Der Lauf löscht das Schema public. Schutz davor, versehentlich die Dev- oder Produktionsdatenbank zu leeren.
    if (url && !/test/i.test(new URL(url).pathname)) {
      throw new Error(`PG_TEST_URL muss auf eine Test-Datenbank zeigen (Name mit "test"), nicht ${new URL(url).pathname}. Nimm npm run test:pg.`);
    }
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
  const services = createServices({
    db,
    mailer,
    auth: authConfig({ baseUrl: 'https://quiz.example', secret: 'test-secret-0123456789' }),
    now: () => clock.now,
    rng: seededRng(1),
  });
  return { services, deps: services.auth, mailer, clock };
}

/**
 * Eigene Datenbank auf dem Stand vor einer Migration, für Tests, deren SQL auf dem heutigen Schema nicht mehr läuft.
 * Der Aufrufer schließt sie.
 */
export async function createDbBefore(migration: string): Promise<Db> {
  const dir = await mkdtemp(join(tmpdir(), 'oq-migrations-'));
  try {
    for (const file of await readdir(MIGRATIONS_DIR)) {
      if (file < migration) await cp(join(MIGRATIONS_DIR, file), join(dir, file));
    }
    const db = await createPgliteDb();
    await migrate(db, dir);
    return db;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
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

// ---------------------------------------------------------------------------
// Fixtures für Spiel-Tests
// ---------------------------------------------------------------------------

import type { Queryable } from '../src/db/types';

export const CATEGORY_IDS = [
  'geografie', 'geschichte', 'wissenschaft', 'natur', 'sport', 'kunst',
  'musik', 'film', 'literatur', 'essen', 'technik', 'politik',
];

/** Legt Kategorien und freigegebene Fragen an (je Kategorie `perCategory`). */
export async function seedQuestions(db: Queryable, perCategory = 8, categories = CATEGORY_IDS, language = 'de'): Promise<void> {
  for (const [i, id] of categories.entries()) {
    await db.query('INSERT INTO categories (id, name, position) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [
      id,
      id[0]!.toUpperCase() + id.slice(1),
      i,
    ]);
    for (let n = 0; n < perCategory; n++) {
      const q = await db.query<{ id: string }>(
        "INSERT INTO questions (category_id, status, language) VALUES ($1, 'approved', $2) RETURNING id",
        [id, language],
      );
      await db.query(
        `INSERT INTO question_versions (question_id, version, text, answers, correct_index)
         VALUES ($1, 1, $2, $3, $4)`,
        [q.rows[0]!.id, language === 'de' ? `Frage ${id} ${n}?` : `Question ${language} ${id} ${n}?`, ['A', 'B', 'C', 'D'], n % 4],
      );
    }
  }
}

let accountCounter = 0;
/**
 * Direkt angelegtes Konto; mit `guest: true` ohne E-Mail.
 * Die Anlegezeit ist fest und steigt mit jedem Konto (PGlite löst `now()` nur auf Millisekunden auf;
 * gleiche Zeiten machen Sortierungen nach `created_at` zufällig, siehe CODING_STANDARDS.md).
 */
export async function makeAccount(db: Queryable, opts: { guest?: boolean; nickname?: string; elo?: number } = {}): Promise<string> {
  const n = ++accountCounter;
  const { rows } = await db.query<{ id: string }>(
    'INSERT INTO accounts (nickname, email, elo, created_at, last_active_at) VALUES ($1, $2, $3, $4, $4) RETURNING id',
    [opts.nickname ?? `Spieler${n}`, opts.guest ? null : `spieler${n}@example.com`, opts.elo ?? 1000, new Date(T0.getTime() + n)],
  );
  return rows[0]!.id;
}

export type TestRole = 'player' | 'author' | 'reviewer' | 'admin';

/** Konto mit den Voraussetzungen für die gewünschte Rolle (registriert, 30 Tage alt). */
export async function makeUser(db: Queryable, role: TestRole = 'player', nickname?: string): Promise<string> {
  const id = await makeAccount(db, { nickname });
  const old = new Date(T0.getTime() - 30 * 86_400_000);
  const games = role === 'player' ? 2 : 20;
  const accepted = role === 'reviewer' ? 25 : 0;
  await db.query(
    'UPDATE accounts SET created_at = $2, games_played = $3, accepted_contributions = $4, is_admin = $5 WHERE id = $1',
    [id, old, games, accepted, role === 'admin'],
  );
  return id;
}

// ---------------------------------------------------------------------------
// Komplette Partien spielen
// ---------------------------------------------------------------------------

import { currentActor, type GameState } from '@openquiz/core';
import { chooseCategory, createFriendGame, startQuestion, joinFriendGame, submitAnswer, type GameDeps, answerDisplayOrder } from '../src/games';

/**
 * Spielt eine Partie bis zum Ende; `correct[slot]` entscheidet, ob dieser Spieler richtig antwortet.
 * Mit `steps` hört sie nach so vielen Zügen (Kategoriewahl oder Antwort) auf, auch mitten in der Partie.
 */
export async function playOut(deps: GameDeps, gameId: string, ids: [string, string], correct: [boolean, boolean], steps = Infinity): Promise<void> {
  for (let guard = 0; guard < 100 && guard < steps; guard++) {
    const row = await deps.db.query('SELECT state FROM games WHERE id = $1', [gameId]);
    const state = row.rows[0]!.state as GameState;
    if (state.status !== 'active') return;
    const actor = currentActor(state)!;
    const account = ids[actor.slot];
    if (actor.action === 'choose_category') {
      await chooseCategory(deps, gameId, account, state.rounds[actor.roundIndex]!.categoryChoices[0]!);
    } else {
      await startQuestion(deps, gameId, account);
      const q = state.rounds[actor.roundIndex]!.questions[actor.questionIndex]!;
      const original = correct[actor.slot] ? q.correctIndex : (q.correctIndex + 1) % 4;
      await submitAnswer(deps, gameId, account, await shownIndex(deps.db, gameId, actor.slot, actor.roundIndex, actor.questionIndex, original));
    }
  }
  if (steps === Infinity) throw new Error('Partie endet nicht');
}

/** Freundespartie von a (Slot 0) gegen b, komplett gespielt. */
export async function playFriendGame(deps: GameDeps, a: string, b: string, correct: [boolean, boolean]): Promise<string> {
  // b lädt ein, a nimmt an und ist damit Spieler 0.
  const { inviteCode } = await createFriendGame(deps, b);
  const { gameId } = await joinFriendGame(deps, inviteCode, a);
  await playOut(deps, gameId, [a, b], correct);
  return gameId;
}

/** Position, an der eine gespeicherte Antwort dem Spieler angezeigt wird (Antworten werden gemischt). */
export async function shownIndex(
  db: Queryable,
  gameId: string,
  slot: 0 | 1,
  roundIndex: number,
  questionIndex: number,
  original: number,
): Promise<number> {
  const { rows } = await db.query<{ shuffle_salt: string | null }>('SELECT shuffle_salt FROM games WHERE id = $1', [gameId]);
  return answerDisplayOrder({ id: gameId, shuffle_salt: rows[0]!.shuffle_salt }, slot, roundIndex, questionIndex).indexOf(original);
}
