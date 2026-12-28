import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/types';
import { MIGRATIONS_DIR, createTestEnv, makeAccount } from './helpers';

// Migration 0059 setzt auf bestehenden Instanzen neue Reglergrenzen für die Schätzfragen aus 0051.
const migration = (name: string) => readFileSync(join(MIGRATIONS_DIR, name), 'utf8');
const initial = migration('0051_estimate_questions.sql');
const sql = migration('0059_estimate_bounds.sql');

let db: Db;

beforeEach(async () => {
  db = (await createTestEnv()).services.games.db;
  await db.exec('INSERT INTO initial_question_import (started_at, finished_at) VALUES (now(), now())');
  await db.exec(initial);
});

const MILK_TEETH = 'Wie viele Milchzähne hat ein Kind, wenn alle da sind?';

const idOf = async (text: string) =>
  (await db.query<{ id: string }>('SELECT question_id AS id FROM question_versions WHERE text = $1', [text])).rows[0]!.id;

const versions = async (id: string) =>
  (
    await db.query<{ version: number; current: boolean; min: number; max: number; target: number }>(
      `SELECT v.version, v.version = q.current_version AS current, v.estimate_min AS min, v.estimate_max AS max,
              v.estimate_target AS target
         FROM questions q JOIN question_versions v ON v.question_id = q.id
        WHERE q.id = $1 ORDER BY v.version`,
      [id],
    )
  ).rows;

describe('Migration 0059 (Reglergrenzen)', () => {
  it('legt die neuen Grenzen als weitere Version an und behält die alte, auch bei wiederholtem Lauf', async () => {
    const id = await idOf(MILK_TEETH);
    await db.exec(sql);
    await db.exec(sql);
    const [before, after, ...more] = await versions(id);
    expect(more).toEqual([]);
    expect(before).toMatchObject({ version: 1, current: false, min: 0, max: 23, target: 20 });
    expect(after).toMatchObject({ version: 2, current: true, target: 20 });
    expect([after!.min, after!.max]).not.toEqual([0, 23]);
  });

  it('lässt von Hand bearbeitete, gesperrte und Fragen mit offenem Vorschlag unangetastet', async () => {
    const author = await makeAccount(db);
    const [edited, locked, proposed] = await Promise.all(
      [MILK_TEETH, 'Wie viele Knochen hat ein menschlicher Fuß?', 'Wie viele Knochen hat eine menschliche Hand samt Handwurzel?'].map(idOf),
    );
    await db.query('UPDATE question_versions SET authored_by = $2 WHERE question_id = $1', [edited, author]);
    await db.query("UPDATE questions SET status = 'locked' WHERE id = $1", [locked]);
    await db.query("INSERT INTO contributions (kind, question_id, version, author_id) VALUES ('correction', $1, 1, $2)", [proposed, author]);
    await db.exec(sql);
    for (const id of [edited!, locked!, proposed!]) expect(await versions(id)).toHaveLength(1);
  });
});
