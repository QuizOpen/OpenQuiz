import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { importQuestions, type ImportFile } from '../src/questions';
import { createTestEnv, type TestEnv } from './helpers';

let env: TestEnv;
beforeEach(async () => {
  env = await createTestEnv();
  const ids = ['geografie', 'geschichte', 'wissenschaft', 'natur', 'sport', 'kunst', 'musik', 'film', 'literatur', 'essen', 'technik', 'politik'];
  for (const [i, id] of ids.entries()) await env.deps.db.query('INSERT INTO categories (id, name, position) VALUES ($1, $1, $2)', [id, i]);
});

const q = (text: string, over = {}) => ({ category: 'geografie', text, correct: 'A', wrong: ['B', 'C', 'D'], ...over });

describe('Fragen-Import', () => {
  it('importiert als ungeprüft, mischt die Antworten stabil und merkt die Lizenz', async () => {
    const file: ImportFile = { source: 'Testquelle', license: 'CC BY-SA 4.0', questions: [q('Was ist die Hauptstadt von Testland?')] };
    expect(await importQuestions(env.deps.db, file)).toEqual({ imported: 1, duplicates: 0, invalid: [] });
    const { rows } = await env.deps.db.query(
      `SELECT q.status, q.origin, q.language, v.answers, v.correct_index, v.license_note
         FROM questions q JOIN question_versions v ON v.question_id = q.id`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'unverified', origin: 'import', language: 'de', license_note: 'Testquelle, CC BY-SA 4.0' });
    expect(rows[0]!.answers[rows[0]!.correct_index]).toBe('A');
    expect([...rows[0]!.answers].sort()).toEqual(['A', 'B', 'C', 'D']);
  });

  it('überspringt Duplikate, auch beim zweiten Lauf, und meldet ungültige Einträge', async () => {
    const file: ImportFile = {
      questions: [q('Was ist die Hauptstadt von Testland?'), q('Was ist die HAUPTSTADT von Testland?'), q('Zu kurz?', {}), q('Frage in unbekannter Kategorie?', { category: 'nope' }), q('Frage mit zu wenig Antworten?', { wrong: ['B'] })],
    };
    const first = await importQuestions(env.deps.db, file);
    expect(first.imported).toBe(1);
    expect(first.duplicates).toBe(1);
    expect(first.invalid.map((i) => i.index)).toEqual([2, 3, 4]);
    const second = await importQuestions(env.deps.db, file);
    expect(second.imported).toBe(0);
    expect(second.duplicates).toBe(2);
  });

  it('kann Fragen sofort freigeben', async () => {
    await importQuestions(env.deps.db, { questions: [q('Wie heißt die Hauptstadt von Testland?')] }, { status: 'approved' });
    const { rows } = await env.deps.db.query("SELECT count(*)::int AS n FROM questions WHERE status = 'approved'");
    expect(rows[0]!.n).toBe(1);
  });

  it('akzeptiert die mitgelieferte deutsche Startdatei vollständig', async () => {
    const file = JSON.parse(readFileSync(new URL('../../../data/questions/de-seed.json', import.meta.url), 'utf8')) as ImportFile;
    const r = await importQuestions(env.deps.db, file, { status: 'approved' });
    expect(r.invalid).toEqual([]);
    expect(r.imported).toBe(119); // eine Naturfrage ist durch eine aus „Obmanns Kinder“ ersetzt
    const { rows } = await env.deps.db.query("SELECT category_id, count(*)::int AS n FROM questions GROUP BY category_id");
    expect(rows).toHaveLength(12);
    expect(rows.every((r) => r.n === (r.category_id === 'natur' ? 9 : 10))).toBe(true);
  });

  it('akzeptiert die englische Startdatei vollständig, getrennt von der deutschen', async () => {
    const load = (name: string) =>
      JSON.parse(readFileSync(new URL(`../../../data/questions/${name}`, import.meta.url), 'utf8')) as ImportFile;
    await importQuestions(env.deps.db, load('de-seed.json'), { status: 'approved' });
    const r = await importQuestions(env.deps.db, load('en-seed.json'), { status: 'approved' });
    expect(r.invalid).toEqual([]);
    expect(r.imported).toBe(120);
    const { rows } = await env.deps.db.query(
      "SELECT category_id, count(*)::int AS n FROM questions WHERE language = 'en' GROUP BY category_id",
    );
    expect(rows).toHaveLength(12);
    expect(rows.every((r) => r.n === 10)).toBe(true);
  });
});
