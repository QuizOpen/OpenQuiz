import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/types';
import { importQuestions, type ImportFile } from '../src/questions';
import { MIGRATIONS_DIR, createTestEnv } from './helpers';

// Migration 0047 spielt die Reihenfolge-Fragen (data/questions/*-order.json) auf bestehenden Instanzen ein.
const sql = readFileSync(join(MIGRATIONS_DIR, '0047_order_questions.sql'), 'utf8');
const [de, en] = (['de', 'en'] as const).map(
  (l) => JSON.parse(readFileSync(new URL(`../../../data/questions/${l}-order.json`, import.meta.url), 'utf8')) as ImportFile,
) as [ImportFile, ImportFile];
const TOTAL = de.questions.length + en.questions.length;

let db: Db;

beforeEach(async () => {
  db = (await createTestEnv()).services.games.db;
  await db.query("INSERT INTO categories (id, name, position, question_type) VALUES ('reihenfolge', 'Reihenfolge', 14, 'order')");
});

const count = async () => (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM questions')).rows[0]!.n;
const finishInitialImport = () => db.exec('INSERT INTO initial_question_import (started_at, finished_at) VALUES (now(), now())');

describe('Migration 0047 (Reihenfolge)', () => {
  it('lässt eine neue Datenbank in Ruhe, die kommt über die Erstbefüllung', async () => {
    await db.exec(sql);
    expect(await count()).toBe(0);
  });

  it('legt auf einer bestehenden Instanz alle Fragen freigegeben und wiederholbar an', async () => {
    await finishInitialImport();
    await db.exec(sql);
    await db.exec(sql);
    expect(await count()).toBe(TOTAL);
    // Je eine Frage aus jeder Quelle (Wikidata, EltonTraits).
    const samples = [...new Map(de.questions.map((q) => [q.source, q])).values()];
    expect(samples).toHaveLength(2);
    for (const sample of samples) {
      const v = await db.query<{ answers: string[]; correct_index: number; answer_values: string[]; source: string; license_note: string }>(
        `SELECT v.answers, v.correct_index, v.answer_values, v.source, v.license_note FROM question_versions v
          WHERE v.text = $1 AND v.answers @> $2::text[]`,
        [sample.text, sample.order],
      );
      expect(v.rows).toEqual([
        { answers: sample.order, correct_index: 0, answer_values: sample.values, source: sample.source, license_note: `${de.source}, ${de.license}` },
      ]);
    }
  });

  it('doppelt nichts, was schon aus den Dateien importiert wurde, und umgekehrt', async () => {
    await finishInitialImport();
    expect((await importQuestions(db, de)).invalid).toEqual([]);
    await db.exec(sql);
    expect(await count()).toBe(TOTAL);
    expect(await importQuestions(db, en)).toMatchObject({ imported: 0, duplicates: en.questions.length });
  });
});
