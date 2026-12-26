import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/types';
import type { ImportFile } from '../src/questions';
import { MIGRATIONS_DIR, createDbBefore, makeAccount } from './helpers';

// Migration 0036 entfernt Fragen zu alten Ereignissen, die kein Allgemeinwissen sind (scripts/questions/data/veraltet.txt).
const DATA = new URL('../../../data/questions/', import.meta.url);
const sql = readFileSync(join(MIGRATIONS_DIR, '0036_retire_outdated_questions.sql'), 'utf8');
const retired = readFileSync(new URL('../../../scripts/questions/data/veraltet.txt', import.meta.url), 'utf8')
  .split('\n')
  .filter((line) => line && !line.startsWith('#'))
  .map((line) => [line.slice(0, line.indexOf('|')), line.slice(line.indexOf('|') + 1)] as const);

const DE = 'In welcher Stadt fanden die Olympischen Sommerspiele 1928 statt?';
const EN = 'Who won the MVP of the 1969 World Series?';
const KEPT = 'In welcher Stadt fanden die Olympischen Sommerspiele 1936 statt?';

let db: Db;

// Die Migration kennt noch den Status „ungeprüft“, den 0056 streicht.
beforeAll(async () => {
  db = await createDbBefore('0056_drop_unverified_status.sql');
});
beforeEach(() => db.exec('DELETE FROM contributions; DELETE FROM questions'));
afterAll(() => db.close());

async function insertQuestion(text: string, language = 'de', status = 'approved', authoredBy: string | null = null): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "INSERT INTO questions (category_id, language, status, origin) VALUES ('sport', $1, $2, 'import') RETURNING id",
    [language, status],
  );
  await db.query('INSERT INTO question_versions (question_id, version, text, answers, correct_index, authored_by) VALUES ($1, 1, $2, $3, 0, $4)', [
    rows[0]!.id,
    text,
    ['a', 'b', 'c', 'd'],
    authoredBy,
  ]);
  return rows[0]!.id;
}

const status = async (id: string) => (await db.query<{ status: string }>('SELECT status FROM questions WHERE id = $1', [id])).rows[0]!.status;

describe('Migration 0036 (veraltete Fragen)', () => {
  it('passt zu den Fragendateien: Entfernte stehen dort nicht mehr, alles andere bleibt', () => {
    const files = readdirSync(DATA).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, DATA), 'utf8')) as ImportFile);
    const present = new Set(files.flatMap((f) => f.questions.map((q) => `${f.language}|${q.text}`)));
    expect(retired.filter(([l, t]) => present.has(`${l}|${t}`))).toEqual([]);
    expect(present.has(`de|${KEPT}`)).toBe(true);
  });

  it('nennt jede Frage der Liste in der Migration', () => {
    expect(retired.filter(([l, t]) => !sql.includes(`('${l}', '${t.replaceAll("'", "''")}')`))).toEqual([]);
  });

  it('entfernt die Fragen je Sprache und lässt andere unberührt', async () => {
    const [de, en, kept, wrongLanguage] = [await insertQuestion(DE), await insertQuestion(EN, 'en'), await insertQuestion(KEPT), await insertQuestion(EN, 'de')];
    await db.exec(sql);
    expect([await status(de), await status(en), await status(kept), await status(wrongLanguage)]).toEqual(['removed', 'removed', 'approved', 'approved']);
  });

  it('lässt gesperrte, von Hand bearbeitete Fragen und offene Korrekturvorschläge unangetastet', async () => {
    const author = await makeAccount(db);
    const locked = await insertQuestion(DE, 'de', 'locked');
    const edited = await insertQuestion(DE, 'de', 'approved', author);
    const proposed = await insertQuestion(DE);
    await db.query('INSERT INTO question_versions (question_id, version, text, answers, correct_index, authored_by) VALUES ($1, 2, $2, $3, 0, $4)', [
      proposed,
      DE,
      ['a', 'b', 'c', 'e'],
      author,
    ]);
    await db.query("INSERT INTO contributions (kind, question_id, version, author_id) VALUES ('correction', $1, 2, $2)", [proposed, author]);
    await db.exec(sql);
    expect([await status(locked), await status(edited), await status(proposed)]).toEqual(['locked', 'approved', 'approved']);
  });

  it('ist wiederholbar und ändert eine leere Datenbank nicht', async () => {
    await db.exec(sql);
    const id = await insertQuestion(DE);
    await db.exec(sql);
    await db.exec(sql);
    expect(await status(id)).toBe('removed');
  });
});
