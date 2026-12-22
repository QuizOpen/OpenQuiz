import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/types';
import { importQuestions, type ImportFile } from '../src/questions';
import { MIGRATIONS_DIR, createTestEnv } from './helpers';

// Migration 0044 legt die Kategorie „Bilderrätsel“ an und spielt data/questions/*-bilder.json auf bestehenden Instanzen ein.
const sql = readFileSync(join(MIGRATIONS_DIR, '0044_picture_puzzles.sql'), 'utf8');
const [de, en] = (['de', 'en'] as const).map(
  (l) => JSON.parse(readFileSync(new URL(`../../../data/questions/${l}-bilder.json`, import.meta.url), 'utf8')) as ImportFile,
) as [ImportFile, ImportFile];
const TOTAL = de.questions.length + en.questions.length;
const IMAGES = new Set(de.questions.map((q) => q.image!.file)).size;

let db: Db;

/** Leere Datenbank samt Datenstand: Die Testumgebung leert alle Tabellen, also auch die Kategorien der Migrationen. */
const emptyDb = async () => (await createTestEnv()).services.games.db;

beforeEach(async () => {
  db = await emptyDb();
});

const count = async (table: 'questions' | 'images') => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0]!.n;
const finishInitialImport = () => db.exec('INSERT INTO initial_question_import (started_at, finished_at) VALUES (now(), now())');

/** Alles, was zu den Fragen gespeichert ist, ohne die zufälligen Kennungen. */
const stored = async () =>
  (await db.query(
    `SELECT q.language, q.category_id, q.status::text, v.text, v.answers, v.correct_index, v.source, v.license_note, v.image,
            v.image_alt, i.width, i.height, i.license, i.author, i.title, i.source_url, i.modified
       FROM questions q JOIN question_versions v ON v.question_id = q.id JOIN images i ON i.file = v.image
      ORDER BY q.language, v.image, v.text`,
  )).rows;

describe('Migration 0044 (Bilderrätsel)', () => {
  it('legt in einer neuen Datenbank nur die Kategorie an, die Fragen kommen über die Erstbefüllung', async () => {
    await db.exec(sql);
    const { rows } = await db.query<{ question_type: string }>("SELECT question_type FROM categories WHERE id = 'bilderraetsel'");
    expect(rows).toEqual([{ question_type: 'image' }]);
    expect(await count('questions')).toBe(0);
    expect(await count('images')).toBe(0);
  });

  it('legt auf einer bestehenden Instanz alles so an wie der Import, auch bei wiederholtem Lauf', async () => {
    await db.exec(sql);
    for (const file of [de, en]) await importQuestions(db, file, { status: 'approved' });
    const imported = await stored();

    db = await emptyDb();
    await finishInitialImport();
    await db.exec(sql);
    await db.exec(sql);
    expect(await count('questions')).toBe(TOTAL);
    expect(await count('images')).toBe(IMAGES);
    expect(await stored()).toEqual(imported);
  });

  it('doppelt nichts, was schon von Hand importiert wurde', async () => {
    await db.exec(sql);
    await finishInitialImport();
    await importQuestions(db, de, { status: 'approved' });
    await db.exec(sql);
    expect(await count('questions')).toBe(TOTAL);
  });
});

describe('Flaggenfragen', () => {
  // Wer zwei davon zur Wahl stellt, lässt raten.
  const twins = [['Indonesien', 'Monaco'], ['Tschad', 'Rumänien']];

  it('stellt nie zwei ununterscheidbare Flaggen gemeinsam zur Wahl', () => {
    const both = de.questions.filter((q) => twins.some((pair) => pair.every((name) => [q.correct, ...q.wrong!].includes(name))));
    expect(both.map((q) => q.correct)).toEqual([]);
  });
});
