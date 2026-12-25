import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { importQuestions, type ImportFile } from '../src/questions';
import type { Db } from '../src/db/types';
import { MIGRATIONS_DIR, createTestEnv, makeAccount, seedQuestions } from './helpers';

// Migration 0055 tauscht auf bestehenden Instanzen Antworten aus, die neben der richtigen vertretbar waren.
const sql = readFileSync(join(MIGRATIONS_DIR, '0055_partial_answers.sql'), 'utf8');
const load = (name: string) =>
  JSON.parse(readFileSync(new URL(`../../../data/questions/${name}.json`, import.meta.url), 'utf8')) as ImportFile;
const FILES = ['de-gerritkainz', 'de-zepcon', 'de-quizzie', 'de-opentdb', 'en-opentdb', 'en-opentriviaqa'].map(load);

interface Fix {
  language: string;
  text: string;
  old_answers: string[];
}

const emptyDb = async () => {
  const db = (await createTestEnv()).services.games.db;
  await seedQuestions(db, 0); // nur die Kategorien
  return db;
};

let db: Db;
let fixes: Fix[];

beforeEach(async () => {
  db = await emptyDb();
  // Die erste Anweisung legt die Liste an; so steht sie nur in der Migration.
  await db.exec(sql.slice(0, sql.indexOf(';\n') + 1));
  fixes = (await db.query<Fix>('SELECT language, text, old_answers FROM partial_answers')).rows;
  await db.exec('DROP TABLE partial_answers');
});

async function insertQuestion(fix: Fix, authoredBy: string | null = null): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "INSERT INTO questions (category_id, language, status, origin) VALUES ('geografie', $1, 'approved', 'import') RETURNING id",
    [fix.language],
  );
  await db.query('INSERT INTO question_versions (question_id, version, text, answers, correct_index, authored_by) VALUES ($1, 1, $2, $3, 0, $4)', [
    rows[0]!.id,
    fix.text,
    fix.old_answers,
    authoredBy,
  ]);
  return rows[0]!.id;
}

const current = async (target: Db, language: string, text: string) =>
  (
    await target.query<{ version: number; answers: string[]; correct_index: number }>(
      `SELECT v.version, v.answers, v.correct_index
         FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
        WHERE q.language = $1 AND v.text = $2`,
      [language, text],
    )
  ).rows[0]!;

describe('Migration 0055 (Teilantworten)', () => {
  it('ergibt dieselben Antworten wie der Import der Fragendateien und ist wiederholbar', async () => {
    expect(fixes).toHaveLength(13);
    for (const fix of fixes) await insertQuestion(fix);
    await db.exec(sql);
    await db.exec(sql);
    const migrated = [];
    for (const fix of fixes) migrated.push(await current(db, fix.language, fix.text));

    // Erst jetzt: Eine weitere Testumgebung leert die Datenbank.
    const imported = await emptyDb();
    for (const file of FILES) {
      const questions = file.questions.filter((q) => fixes.some((f) => f.language === file.language && f.text === q.text));
      await importQuestions(imported, { ...file, questions }, { status: 'approved' });
    }
    for (const [i, fix] of fixes.entries()) {
      const expected = await current(imported, fix.language, fix.text);
      expect(migrated[i], fix.text).toEqual({ ...expected, version: 2 });
    }
  });

  it('lässt von Hand bearbeitete Fragen und andere Antworten unangetastet', async () => {
    const [edited, other] = fixes as [Fix, Fix];
    await insertQuestion(edited, await makeAccount(db));
    await insertQuestion({ ...other, old_answers: ['a', 'b', 'c', 'd'] });
    await db.exec(sql);
    expect((await current(db, edited.language, edited.text)).version).toBe(1);
    expect((await current(db, other.language, other.text)).version).toBe(1);
  });
});
