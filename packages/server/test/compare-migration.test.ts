import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/types';
import { importQuestions, type ImportFile } from '../src/questions';
import { MIGRATIONS_DIR, createTestEnv, seedQuestions } from './helpers';

// Migration 0042 spielt die Vergleichs- und Schätzfragen (data/questions/*-compare.json) auf bestehenden Instanzen ein.
const sql = readFileSync(join(MIGRATIONS_DIR, '0042_compare_questions.sql'), 'utf8');
const [de, en] = (['de', 'en'] as const).map(
  (l) => JSON.parse(readFileSync(new URL(`../../../data/questions/${l}-compare.json`, import.meta.url), 'utf8')) as ImportFile,
) as [ImportFile, ImportFile];
const TOTAL = de.questions.length + en.questions.length;

let db: Db;

beforeEach(async () => {
  db = (await createTestEnv()).services.games.db;
  await seedQuestions(db, 0); // nur die Kategorien
});

const count = async () => (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM questions')).rows[0]!.n;
const finishInitialImport = () => db.exec('INSERT INTO initial_question_import (started_at, finished_at) VALUES (now(), now())');

describe('Migration 0042 (Vergleichen und Schätzen)', () => {
  it('lässt eine neue Datenbank in Ruhe, die kommt über die Erstbefüllung', async () => {
    await db.exec(sql);
    expect(await count()).toBe(0);
  });

  it('legt auf einer bestehenden Instanz alle Fragen freigegeben und wiederholbar an', async () => {
    await finishInitialImport();
    await db.exec(sql);
    await db.exec(sql);
    expect(await count()).toBe(TOTAL);
    // Jede Zeile muss zu ihrer Datei passen: Kategorie, Freigabe und richtige Antwort
    for (const file of [de, en]) {
      const stored = await db.query<{ text: string; category_id: string; right: string }>(
        `SELECT v.text, q.category_id, v.answers[v.correct_index + 1] AS right FROM questions q
           JOIN question_versions v ON v.question_id = q.id WHERE q.language = $1 AND q.status = 'approved'`,
        [file.language],
      );
      const byText = (a: string[], b: string[]) => a[0]!.localeCompare(b[0]!);
      expect(stored.rows.map((r) => [r.text, r.category_id, r.right]).sort(byText)).toEqual(
        // Vergleichsfragen haben vier Antworten; `correct` fehlt nur anderen Fragetypen.
        file.questions.map((q) => [q.text, q.category, q.correct!]).sort(byText),
      );
    }
  });

  it('doppelt nichts, was schon von Hand importiert wurde', async () => {
    await finishInitialImport();
    await importQuestions(db, de);
    await db.exec(sql);
    expect(await count()).toBe(TOTAL);
  });
});
