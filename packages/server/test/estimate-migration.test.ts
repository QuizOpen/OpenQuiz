import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { estimatePosition, isValidEstimate } from '@openquiz/core';
import type { Db } from '../src/db/types';
import { importQuestions, type ImportFile } from '../src/questions';
import { MIGRATIONS_DIR, createTestEnv } from './helpers';

// Migration 0051 legt die Kategorie „Schätzen“ an und spielt data/questions/*-schaetzen.json auf bestehenden Instanzen ein.
const migration = (name: string) => readFileSync(join(MIGRATIONS_DIR, name), 'utf8');
const sql = migration('0051_estimate_questions.sql');
// Die heutigen Reglergrenzen bekommen bestehende Instanzen erst mit 0059.
const bounds = migration('0059_estimate_bounds.sql');
const [de, en] = (['de', 'en'] as const).map(
  (l) => JSON.parse(readFileSync(new URL(`../../../data/questions/${l}-schaetzen.json`, import.meta.url), 'utf8')) as ImportFile,
) as [ImportFile, ImportFile];
const TOTAL = de.questions.length + en.questions.length;

let db: Db;

/** Leere Datenbank samt Datenstand: Die Testumgebung leert alle Tabellen, also auch die Kategorien der Migrationen. */
const emptyDb = async () => (await createTestEnv()).services.games.db;

beforeEach(async () => {
  db = await emptyDb();
});

const count = async () => (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM questions')).rows[0]!.n;
const finishInitialImport = () => db.exec('INSERT INTO initial_question_import (started_at, finished_at) VALUES (now(), now())');

/** Alles, was zu den Fragen gespeichert ist, ohne die zufälligen Kennungen. */
const stored = async () =>
  (await db.query(
    `SELECT q.language, q.category_id, q.status::text, v.text, v.answers, v.correct_index, v.source, v.license_note,
            v.estimate_target, v.estimate_min, v.estimate_max, v.estimate_step, v.estimate_unit
       FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
      ORDER BY q.language, v.text`,
  )).rows;

describe('Migration 0051 (Schätzen)', () => {
  it('legt in einer neuen Datenbank nur die Kategorie an, die Fragen kommen über die Erstbefüllung', async () => {
    await db.exec(sql);
    const { rows } = await db.query<{ question_type: string }>("SELECT question_type FROM categories WHERE id = 'schaetzen'");
    expect(rows).toEqual([{ question_type: 'estimate' }]);
    expect(await count()).toBe(0);
  });

  it('legt auf einer bestehenden Instanz alles so an wie der Import, auch bei wiederholtem Lauf', async () => {
    await db.exec(sql);
    for (const file of [de, en]) await importQuestions(db, file);
    const imported = await stored();

    db = await emptyDb();
    await finishInitialImport();
    for (const step of [sql, sql, bounds, bounds]) await db.exec(step);
    expect(await count()).toBe(TOTAL);
    expect(await stored()).toEqual(imported);
  });
});

describe('Schätzfragen im Bestand', () => {
  it('hat rund 200 oder mehr Fragen je Sprache, in beiden dieselben Werte', () => {
    expect(de.questions.length).toBeGreaterThanOrEqual(200);
    const values = (file: ImportFile) => file.questions.map((q) => ({ ...q.estimate!, unit: undefined }));
    expect(values(en)).toEqual(values(de));
  });

  it('hat für jede Frage einen gültigen Regler', () => {
    const broken = [...de.questions, ...en.questions].filter((q) => !isValidEstimate(q.estimate!)).map((q) => q.text);
    expect(broken).toEqual([]);
  });

  // Läge die Lösung regelmäßig in der Mitte, gewänne, wer den Regler stehen lässt.
  it('verteilt die Lösungen über den Regler, statt sie in die Mitte zu legen', () => {
    const positions = de.questions.map((q) => estimatePosition(q.estimate!, q.estimate!.target));
    expect(Math.min(...positions)).toBeGreaterThanOrEqual(0.05 - 1e-9);
    expect(Math.max(...positions)).toBeLessThanOrEqual(0.95 + 1e-9);
    // Jedes Fünftel des Bereichs von 5 bis 95 % bekommt einen spürbaren Anteil.
    const share = [0, 1, 2, 3, 4].map((i) => positions.filter((p) => Math.min(4, Math.floor((p - 0.05) / 0.18)) === i).length / positions.length);
    expect(Math.min(...share)).toBeGreaterThan(0.14);
    expect(Math.max(...share)).toBeLessThan(0.27);
  });

  // Die Grenzen stehen vor dem Tipp da: Folgt aus ihnen, auf welcher Seite die Lösung liegt, braucht es kein Wissen.
  it('verrät mit den Grenzen nicht, auf welcher Seite die Lösung liegt', () => {
    // Jahreszahlen (ohne Einheit) zählen nicht mit: Ihre untere Grenze liegt weit über null.
    const quantities = de.questions.map((q) => q.estimate!).filter((e) => e.unit !== null && e.min >= 0);
    const groups = {
      abNull: quantities.filter((e) => e.min === 0),
      knappUeberNull: quantities.filter((e) => e.min > 0 && e.min / e.max < 0.25),
      weitUeberNull: quantities.filter((e) => e.min / e.max >= 0.25),
    };
    for (const [name, group] of Object.entries(groups)) {
      expect(group.length, name).toBeGreaterThan(20);
      const positions = group.map((e) => estimatePosition(e, e.target));
      const below = positions.filter((p) => p < 0.5).length / positions.length;
      expect(below, name).toBeGreaterThan(0.35);
      expect(below, name).toBeLessThan(0.65);
    }
  });
});
