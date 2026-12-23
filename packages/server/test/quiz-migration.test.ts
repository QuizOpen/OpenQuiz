import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ImportFile } from '../src/questions';
import { MIGRATIONS_DIR, createTestEnv, makeAccount, seedQuestions } from './helpers';
import type { Db } from '../src/db/types';

// Migration 0019 spielt die Quizfragen (data/questions/*-quiz.json) auf bestehenden Instanzen ein.
const sql = readFileSync(join(MIGRATIONS_DIR, '0019_quiz_questions.sql'), 'utf8');
const quiz = (['de', 'en'] as const).map((l) => JSON.parse(readFileSync(new URL(`../../../data/questions/${l}-quiz.json`, import.meta.url), 'utf8')) as ImportFile);
// 0019 enthält noch eine deutsche Frage, die seit 0025 ersetzt ist und nicht mehr in de-quiz.json steht.
const GERMAN = quiz[0]!.questions.length + 1;
const TOTAL = GERMAN + quiz[1]!.questions.length;

const KIEL = 'Wie heißt die Landeshauptstadt des deutschen Bundeslandes Schleswig-Holstein?';

let db: Db;

beforeEach(async () => {
  db = (await createTestEnv()).services.games.db;
  await seedQuestions(db, 0); // nur die Kategorien
});

async function insertQuestion(text: string, answers: string[], correctIndex: number, authoredBy: string | null = null): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "INSERT INTO questions (category_id, language, status, origin) VALUES ('geografie', 'de', 'approved', 'import') RETURNING id",
  );
  await db.query('INSERT INTO question_versions (question_id, version, text, answers, correct_index, authored_by) VALUES ($1, 1, $2, $3, $4, $5)', [
    rows[0]!.id,
    text,
    answers,
    correctIndex,
    authoredBy,
  ]);
  return rows[0]!.id;
}

const count = async () => (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM questions')).rows[0]!.n;

describe('Migration 0019 (Quizfragen)', () => {
  it('lässt eine neue Datenbank in Ruhe, die kommt über die Erstbefüllung', async () => {
    await db.exec(sql);
    expect(await count()).toBe(0);
  });

  describe('auf einer bestehenden Instanz', () => {
    beforeEach(async () => {
      await db.exec('INSERT INTO initial_question_import (started_at, finished_at) VALUES (now(), now())');
    });

    it('legt alle Fragen freigegeben an, mit gültigem Inhalt', async () => {
      await db.exec(sql);
      expect(await count()).toBe(TOTAL);
      const { rows } = await db.query<{ status: string; language: string; n: number }>(
        'SELECT status, language, count(*)::int AS n FROM questions GROUP BY 1, 2 ORDER BY 2',
      );
      expect(rows).toEqual([
        { status: 'approved', language: 'de', n: GERMAN },
        { status: 'approved', language: 'en', n: quiz[1]!.questions.length },
      ]);
      const sample = quiz[0]!.questions[0]!;
      const v = await db.query<{ answers: string[]; correct_index: number; license_note: string }>(
        'SELECT answers, correct_index, license_note FROM question_versions WHERE text = $1',
        [sample.text],
      );
      expect(v.rows[0]!.answers[v.rows[0]!.correct_index]).toBe(sample.correct);
      expect([...v.rows[0]!.answers].sort()).toEqual([sample.correct!, ...sample.wrong!].sort());
      expect(v.rows[0]!.license_note).toContain('CC BY-SA 4.0');
    });

    it('überspringt vorhandene Fragen mit gleichem Text', async () => {
      const sample = quiz[0]!.questions[0]!;
      await insertQuestion(sample.text, ['a', 'b', 'c', 'd'], 0);
      await db.exec(sql);
      expect(await count()).toBe(TOTAL);
    });

    it('ersetzt die falschen Antworten der Landeshauptstadt-Fragen als neue Version', async () => {
      const id = await insertQuestion(KIEL, ['Kiel', 'München', 'Erfurt', 'Stuttgart'], 0);
      await db.exec(sql);
      const q = await db.query<{ current_version: number }>('SELECT current_version FROM questions WHERE id = $1', [id]);
      expect(q.rows[0]!.current_version).toBe(2);
      const versions = await db.query<{ version: number; answers: string[]; correct_index: number }>(
        'SELECT version, answers, correct_index FROM question_versions WHERE question_id = $1 ORDER BY version',
        [id],
      );
      expect(versions.rows).toHaveLength(2);
      expect(versions.rows[0]!.answers).toContain('München'); // alte Fassung bleibt im Verlauf
      const now = versions.rows[1]!;
      expect(now.answers[now.correct_index]).toBe('Kiel');
      expect([...now.answers].sort()).toEqual(['Flensburg', 'Kiel', 'Lübeck', 'Neumünster']);
    });

    it('lässt von Hand bearbeitete Fassungen unangetastet', async () => {
      const id = await insertQuestion(KIEL, ['Kiel', 'Lübeck', 'Erfurt', 'Stuttgart'], 0, await makeAccount(db));
      await db.exec(sql);
      expect((await db.query<{ current_version: number }>('SELECT current_version FROM questions WHERE id = $1', [id])).rows[0]!.current_version).toBe(1);
    });

    it('ist wiederholbar, ohne etwas zu doppeln', async () => {
      const id = await insertQuestion(KIEL, ['Kiel', 'München', 'Erfurt', 'Stuttgart'], 0);
      await db.exec(sql);
      await db.exec(sql);
      expect(await count()).toBe(TOTAL + 1);
      expect((await db.query<{ current_version: number }>('SELECT current_version FROM questions WHERE id = $1', [id])).rows[0]!.current_version).toBe(2);
    });
  });
});
