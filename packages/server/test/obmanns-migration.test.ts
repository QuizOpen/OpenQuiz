import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { importQuestions, type ImportFile } from '../src/questions';
import type { Db } from '../src/db/types';
import { MIGRATIONS_DIR, createTestEnv, makeAccount, seedQuestions } from './helpers';

// Migration 0025 gibt Dubletten auf bestehenden Instanzen die Formulierung aus „Obmanns Kinder“.
const DATA = new URL('../../../data/questions/', import.meta.url);
const load = (name: string) => JSON.parse(readFileSync(new URL(name, DATA), 'utf8')) as ImportFile;
const sql = readFileSync(join(MIGRATIONS_DIR, '0025_obmanns_wording.sql'), 'utf8');
const replaced = readFileSync(new URL('../../../scripts/questions/data/obmanns-tausch.txt', import.meta.url), 'utf8')
  .split('\n')
  .filter((line) => line && !line.startsWith('#'))
  .map((line) => line.slice(line.indexOf('|') + 1));
// Vier der neuen Fassungen hat Migration 0036 später als veraltet entfernt; sie stehen nicht mehr in der Datei.
const retired = readFileSync(new URL('../../../scripts/questions/data/veraltet.txt', import.meta.url), 'utf8')
  .split('\n')
  .filter((line) => line && !line.startsWith('#'))
  .map((line) => line.slice(line.indexOf('|') + 1));

const OLD = 'Wie heißt die Hauptstadt des Staates Kenia?';
const NEW = 'Was ist die Hauptstadt von Kenia?';
const TWINS = ['In welchem Jahr eroberte Wilhelm der Eroberer England?', 'In welchem Jahr fand die Schlacht bei Hastings statt?'];
const LEFTOVER = 'Wann landete der erste Mensch auf dem Mond?';

let db: Db;

beforeEach(async () => {
  db = (await createTestEnv()).services.games.db;
  await seedQuestions(db, 0); // nur die Kategorien
});

async function insertQuestion(text: string, authoredBy: string | null = null): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "INSERT INTO questions (category_id, language, status, origin) VALUES ('geografie', 'de', 'approved', 'import') RETURNING id",
  );
  await db.query('INSERT INTO question_versions (question_id, version, text, answers, correct_index, authored_by) VALUES ($1, 1, $2, $3, 0, $4)', [
    rows[0]!.id,
    text,
    ['a', 'b', 'c', 'd'],
    authoredBy,
  ]);
  return rows[0]!.id;
}

async function current(id: string) {
  const { rows } = await db.query<{ status: string; version: number; text: string; answers: string[]; correct_index: number; license_note: string }>(
    `SELECT q.status, v.version, v.text, v.answers, v.correct_index, v.license_note
       FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version WHERE q.id = $1`,
    [id],
  );
  return rows[0]!;
}

describe('Migration 0025 (Formulierungen aus Obmanns Kinder)', () => {
  it('passt zu den Fragendateien: ersetzte Fragen sind dort entfernt', () => {
    const texts = new Set(readdirSync(DATA).filter((f) => f.startsWith('de-') && f.endsWith('.json')).flatMap((f) => load(f).questions.map((q) => q.text)));
    expect(replaced.filter((text) => texts.has(text))).toEqual([]);
  });

  it('gibt der vorhandenen Frage die neue Fassung wie der Import und behält die alte im Verlauf', async () => {
    const id = await insertQuestion(OLD);
    await db.exec(sql);
    const now = await current(id);
    expect(now).toMatchObject({ status: 'approved', version: 2, text: NEW });
    expect(now.license_note).toContain('unklar');

    const expected = load('de-obmannskinder.json').questions.find((q) => q.text === NEW)!;
    expect(now.answers[now.correct_index]).toBe(expected.correct);
    const other = (await createTestEnv()).services.games.db;
    await seedQuestions(other, 0);
    await importQuestions(other, { questions: [expected] });
    const imported = await other.query<{ answers: string[] }>('SELECT answers FROM question_versions WHERE text = $1', [NEW]);
    expect(now.answers).toEqual(imported.rows[0]!.answers);
  });

  it('ergibt zusammen mit dem späteren Import keine Dubletten', async () => {
    for (const text of replaced) await insertQuestion(text);
    await db.exec(sql);
    // Nur die getauschten Fragen importieren: Die ganze Datei dauert länger, als ein Test darf.
    const swapped = load('de-obmannskinder.json').questions.filter((q) => sql.includes(`'${q.text.replaceAll("'", "''")}'`));
    const result = await importQuestions(db, { questions: swapped }, { status: 'approved' });
    expect(result).toMatchObject({ imported: 0, duplicates: swapped.length, invalid: [] });
    const { rows } = await db.query<{ text: string; n: number }>(
      `SELECT v.text, count(*)::int AS n FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
        WHERE q.status = 'approved' GROUP BY v.text`,
    );
    expect(rows.filter((r) => r.n > 1)).toEqual([]);
    expect(rows.filter((r) => replaced.includes(r.text))).toEqual([]);
    expect(rows.filter((r) => !retired.includes(r.text))).toHaveLength(swapped.length);
  }, 30_000);

  it('entfernt überzählige Dubletten', async () => {
    const ids = [await insertQuestion(TWINS[0]!), await insertQuestion(TWINS[1]!), await insertQuestion(LEFTOVER)];
    await db.exec(sql);
    const after = await Promise.all(ids.map(current));
    expect(after.map((q) => q.status)).toEqual(['approved', 'removed', 'removed']);
    expect(after[0]!.version).toBe(2);
  });

  it('lässt von Hand bearbeitete Fragen und offene Korrekturvorschläge unangetastet', async () => {
    const author = await makeAccount(db);
    const edited = await insertQuestion(OLD, author);
    const proposed = await insertQuestion(LEFTOVER);
    await db.query('INSERT INTO question_versions (question_id, version, text, answers, correct_index, authored_by) VALUES ($1, 2, $2, $3, 0, $4)', [
      proposed,
      LEFTOVER,
      ['a', 'b', 'c', 'e'],
      author,
    ]);
    await db.query("INSERT INTO contributions (kind, question_id, version, author_id) VALUES ('correction', $1, 2, $2)", [proposed, author]);
    await db.exec(sql);
    expect(await current(edited)).toMatchObject({ status: 'approved', version: 1 });
    expect(await current(proposed)).toMatchObject({ status: 'approved', version: 1 });
  });

  it('zählt nach abgelehnten Vorschlägen richtig weiter und ist wiederholbar', async () => {
    const id = await insertQuestion(OLD);
    await db.query('INSERT INTO question_versions (question_id, version, text, answers, correct_index) VALUES ($1, 2, $2, $3, 0)', [id, OLD, ['a', 'b', 'c', 'e']]);
    await db.exec(sql);
    await db.exec(sql);
    expect(await current(id)).toMatchObject({ status: 'approved', version: 3, text: NEW });
  });
});
