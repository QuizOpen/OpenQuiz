import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/types';
import { importQuestions, type ImportFile } from '../src/questions';
import { MIGRATIONS_DIR, createTestEnv, seedQuestions } from './helpers';

// Migration 0061 spielt die Fragen zu Memes und Popkultur (data/questions/*-popkultur.json) auf bestehenden Instanzen ein.
const sql = readFileSync(join(MIGRATIONS_DIR, '0061_popkultur_questions.sql'), 'utf8');
const [de, en] = (['de', 'en'] as const).map(
  (l) => JSON.parse(readFileSync(new URL(`../../../data/questions/${l}-popkultur.json`, import.meta.url), 'utf8')) as ImportFile,
) as [ImportFile, ImportFile];
const TOTAL = de.questions.length + en.questions.length;

let db: Db;

beforeEach(async () => {
  db = (await createTestEnv()).services.games.db;
  await seedQuestions(db, 0); // nur die Kategorien
});

const count = async () => (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM questions')).rows[0]!.n;
const finishInitialImport = () => db.exec('INSERT INTO initial_question_import (started_at, finished_at) VALUES (now(), now())');

describe('Migration 0061 (Memes & Popkultur)', () => {
  it('lässt eine neue Datenbank in Ruhe, die kommt über die Erstbefüllung', async () => {
    await db.exec(sql);
    expect(await count()).toBe(0);
  });

  it('legt auf einer bestehenden Instanz alle Fragen freigegeben und wiederholbar an', async () => {
    await finishInitialImport();
    await db.exec(sql);
    await db.exec(sql);
    expect(await count()).toBe(TOTAL);
    const approved = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM questions WHERE status = 'approved' AND category_id IN ('kunst', 'politik', 'film')");
    expect(approved.rows[0]!.n).toBe(TOTAL);
    const sample = de.questions[0]!;
    const v = await db.query<{ answers: string[]; correct_index: number }>('SELECT answers, correct_index FROM question_versions WHERE text = $1', [sample.text]);
    expect(v.rows[0]!.answers[v.rows[0]!.correct_index]).toBe(sample.correct);
  });

  it('doppelt nichts, was schon von Hand importiert wurde', async () => {
    await finishInitialImport();
    await importQuestions(db, de);
    await db.exec(sql);
    expect(await count()).toBe(TOTAL);
  });
});
