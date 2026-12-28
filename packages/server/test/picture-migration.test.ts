import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/types';
import { importQuestions, type ImportFile } from '../src/questions';
import { MIGRATIONS_DIR, createTestEnv } from './helpers';

// Die Migrationen des Bilderrätsels spielen die Dateien aus data/questions auf bestehenden Instanzen ein: 0044 legt die
// Kategorie an und bringt Flaggen und Umrisse, 0048 Wappen, Logos, Kunstwerke und Stadtpläne; 0054 stellt danach einen
// Teil der Kunstwerkfragen auf den Titel um, 0060 bringt weitere Logos und stellt die falschen Antworten auf die Branche um.
const migration = (name: string) => readFileSync(join(MIGRATIONS_DIR, name), 'utf8');
const category = migration('0044_picture_puzzles.sql');
const load = (name: string) =>
  JSON.parse(readFileSync(new URL(`../../../data/questions/${name}.json`, import.meta.url), 'utf8')) as ImportFile;

const MIGRATIONS = [
  { title: 'Migration 0044 (Flaggen und Umrisse)', files: ['0044_picture_puzzles.sql'], topics: ['bilder'] },
  {
    title: 'Migrationen 0048, 0054 und 0060 (Wappen, Logos, Kunstwerke, Stadtpläne)',
    files: ['0048_more_picture_puzzles.sql', '0054_painting_titles.sql', '0060_more_logos.sql'],
    topics: ['wappen', 'logos', 'gemaelde', 'stadtplaene'],
  },
];
const de = load('de-bilder');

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
       FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
       JOIN images i ON i.file = v.image
      ORDER BY q.language, v.image, v.text`,
  )).rows;

describe.each(MIGRATIONS)('$title', ({ files: names, topics }) => {
  const sqls = names.map(migration);
  /** Jede Migration zweimal, bevor die nächste folgt. */
  const migrate = async () => {
    for (const sql of sqls) {
      await db.exec(sql);
      await db.exec(sql);
    }
  };
  const files = (['de', 'en'] as const).flatMap((language) => topics.map((topic) => load(`${language}-${topic}`)));
  const total = files.reduce((sum, f) => sum + f.questions.length, 0);
  const images = new Set(files.flatMap((f) => f.questions.map((q) => q.image!.file))).size;

  /** Die Kategorie stammt aus 0044; vor der Erstbefüllung legt diese Migration nichts sonst an. */
  const prepare = async () => {
    if (sqls[0] !== category) await db.exec(category);
  };

  it('legt in einer neuen Datenbank keine Fragen an, die kommen über die Erstbefüllung', async () => {
    await prepare();
    await migrate();
    const { rows } = await db.query<{ question_type: string }>("SELECT question_type FROM categories WHERE id = 'bilderraetsel'");
    expect(rows).toEqual([{ question_type: 'image' }]);
    expect(await count('questions')).toBe(0);
    expect(await count('images')).toBe(0);
  });

  it('legt auf einer bestehenden Instanz alles so an wie der Import, auch bei wiederholtem Lauf', async () => {
    await db.exec(category);
    for (const f of files) await importQuestions(db, f);
    const imported = await stored();
    expect(imported).toHaveLength(total);

    db = await emptyDb();
    await prepare();
    await finishInitialImport();
    await migrate();
    expect(await count('questions')).toBe(total);
    expect(await count('images')).toBe(images);
    expect(await stored()).toEqual(imported);
  });

  it('doppelt nichts, was schon von Hand importiert wurde', async () => {
    await prepare();
    await finishInitialImport();
    for (const f of files.filter((f) => f.language === 'de')) await importQuestions(db, f);
    await migrate();
    const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM questions WHERE status <> 'removed'");
    expect(rows[0]!.n).toBe(total);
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
