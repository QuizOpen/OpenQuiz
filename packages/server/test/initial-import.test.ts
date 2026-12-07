import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { importInitialQuestions, importQuestions, type ImportFile } from '../src/questions';
import { createTestEnv, type TestEnv } from './helpers';

let env: TestEnv;
let dir: string;
const q = (text: string) => ({ category: 'geografie', text, correct: 'A', wrong: ['B', 'C', 'D'] });
const de: ImportFile = { language: 'de', source: 'Test', license: 'CC0', questions: [q('Erste deutsche Testfrage?'), q('Zweite deutsche Testfrage?')] };
const en: ImportFile = { language: 'en', questions: [q('First English test question?')] };

beforeEach(async () => {
  env = await createTestEnv();
  await env.deps.db.query("INSERT INTO categories (id, name, position) VALUES ('geografie', 'Geografie', 0)");
  dir = mkdtempSync(join(tmpdir(), 'openquiz-questions-'));
  writeFileSync(join(dir, 'de-test.json'), JSON.stringify(de));
  writeFileSync(join(dir, 'en-test.json'), JSON.stringify(en));
  writeFileSync(join(dir, 'README.md'), '# keine Fragen');
});

const counts = async () =>
  (await env.deps.db.query<{ language: string; status: string; n: number }>(
    'SELECT language, status::text, count(*)::int AS n FROM questions GROUP BY 1, 2 ORDER BY 1, 2',
  )).rows;

describe('Erstbefüllung mit Fragen', () => {
  it('importiert in eine neue Datenbank alle Dateien freigegeben, und das nur einmal', async () => {
    const results = await importInitialQuestions(env.deps.db, dir);
    expect(results?.map((r) => [r.file, r.imported])).toEqual([['de-test.json', 2], ['en-test.json', 1]]);
    expect(await counts()).toEqual([
      { language: 'de', status: 'approved', n: 2 },
      { language: 'en', status: 'approved', n: 1 },
    ]);
    expect(await importInitialQuestions(env.deps.db, dir)).toBeNull();
  });

  it('setzt eine abgebrochene Erstbefüllung fort', async () => {
    await env.deps.db.query('INSERT INTO initial_question_import DEFAULT VALUES');
    await importQuestions(env.deps.db, de, { status: 'approved' });
    const results = await importInitialQuestions(env.deps.db, dir);
    expect(results?.map((r) => [r.file, r.imported, r.duplicates])).toEqual([['de-test.json', 0, 2], ['en-test.json', 1, 0]]);
    expect(await importInitialQuestions(env.deps.db, dir)).toBeNull();
  });

  it('lässt abgeschlossene Installationen in Ruhe', async () => {
    await env.deps.db.query('INSERT INTO initial_question_import (finished_at) VALUES (now())');
    expect(await importInitialQuestions(env.deps.db, dir)).toBeNull();
    expect(await counts()).toEqual([]);
  });
});
