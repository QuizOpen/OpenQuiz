import { beforeEach, describe, expect, it } from 'vitest';
import type { GameState } from '@openquiz/core';
import { chooseCategory, createFriendGame, joinFriendGame, type GameDeps } from '../src/games';
import {
  NEWS_CATEGORY_ID,
  NEWS_LIFETIME_DAYS,
  NEWS_MIN_FRESH_QUESTIONS,
  adminSetQuestionStatus,
  getReviewQueue,
  importNewsEditions,
  newsExpiry,
  parseNewsUrl,
  proposeCorrection,
  reportQuestion,
  submitCorrection,
  submitQuestion,
  type FetchText,
  type QuestionDeps,
} from '../src/questions';
import { createTestEnv, makeAccount, makeUser, seedQuestions, T0, type TestEnv } from './helpers';

const DAY = 86_400_000;

let env: TestEnv;
let deps: QuestionDeps & GameDeps;
beforeEach(async () => {
  env = await createTestEnv();
  deps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
  await seedQuestions(deps.db);
});

/** Legt `fresh` frische und `old` abgelaufene Fragen der Kategorie „Aktuelles“ an. */
async function seedNews(fresh: number, old = 0): Promise<void> {
  await deps.db.query("INSERT INTO categories (id, name, position) VALUES ('aktuelles', 'Aktuelles (KI)', 13) ON CONFLICT DO NOTHING");
  for (let n = 0; n < fresh + old; n++) {
    const expires = n < fresh ? new Date(T0.getTime() + 20 * DAY) : new Date(T0.getTime() - DAY);
    const q = await deps.db.query<{ id: string }>(
      "INSERT INTO questions (category_id, status, language, origin, expires_at) VALUES ('aktuelles', 'approved', 'de', 'ai', $1) RETURNING id",
      [expires],
    );
    await deps.db.query(
      "INSERT INTO question_versions (question_id, version, text, answers, correct_index, source) VALUES ($1, 1, $2, $3, $4, 'Testquelle, 1. Januar 2026 https://example.org/a')",
      [q.rows[0]!.id, `Aktuelle Frage ${n}?`, ['A', 'B', 'C', 'D'], n % 4],
    );
  }
}

const freshNewsQuestionId = async (): Promise<string> =>
  (await deps.db.query<{ id: string }>("SELECT id FROM questions WHERE category_id = 'aktuelles' AND expires_at > $1 ORDER BY id LIMIT 1", [T0])).rows[0]!.id;

async function readState(gameId: string): Promise<GameState> {
  return (await deps.db.query('SELECT state FROM games WHERE id = $1', [gameId])).rows[0]!.state;
}

async function newGame(): Promise<{ gameId: string; a: string; b: string }> {
  const a = await makeAccount(deps.db);
  const b = await makeAccount(deps.db);
  const { inviteCode } = await createFriendGame(deps, b);
  const { gameId } = await joinFriendGame(deps, inviteCode, a);
  return { gameId, a, b };
}

/** Alle Kategorien, die in mehreren neuen Partien zur Wahl standen. */
async function offeredCategories(games = 4): Promise<Set<string>> {
  const offered = new Set<string>();
  for (let i = 0; i < games; i++) {
    const { gameId } = await newGame();
    for (const r of (await readState(gameId)).rounds) r.categoryChoices.forEach((c) => offered.add(c));
  }
  return offered;
}

describe('Ablauf der aktuellen Fragen im Spiel', () => {
  it('bietet die Kategorie erst ab genug frischen Fragen an', async () => {
    await seedNews(NEWS_MIN_FRESH_QUESTIONS - 1, 30);
    expect((await offeredCategories()).has(NEWS_CATEGORY_ID)).toBe(false);
  });

  it('bietet sie an, sobald genug frische Fragen da sind', async () => {
    await seedNews(NEWS_MIN_FRESH_QUESTIONS);
    expect((await offeredCategories()).has(NEWS_CATEGORY_ID)).toBe(true);
  });

  it('zieht frische Fragen, solange es genug gibt', async () => {
    await seedNews(NEWS_MIN_FRESH_QUESTIONS, 20);
    const { gameId, a } = await newGame();
    await deps.db.query(`UPDATE games SET state = jsonb_set(state, '{rounds,0,categoryChoices}', '["aktuelles","sport","musik"]') WHERE id = $1`, [gameId]);
    await chooseCategory(deps, gameId, a, NEWS_CATEGORY_ID);
    const ids = (await readState(gameId)).rounds[0]!.questions.map((q) => q.id);
    const { rows } = await deps.db.query<{ expired: boolean }>('SELECT expires_at <= $2 AS expired FROM questions WHERE id = ANY($1::uuid[])', [ids, T0]);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => !r.expired)).toBe(true);
  });

  it('greift in einer laufenden Partie auf abgelaufene Fragen zurück, statt die Wahl scheitern zu lassen', async () => {
    await seedNews(NEWS_MIN_FRESH_QUESTIONS);
    const { gameId, a } = await newGame();
    await deps.db.query(`UPDATE games SET state = jsonb_set(state, '{rounds,0,categoryChoices}', '["aktuelles","sport","musik"]') WHERE id = $1`, [gameId]);
    // Die Ausgaben laufen ab, bevor die Kategorie gewählt wird.
    env.clock.advance(60 * DAY);
    await chooseCategory(deps, gameId, a, NEWS_CATEGORY_ID);
    expect((await readState(gameId)).rounds[0]!.questions).toHaveLength(3);
  });
});

describe('Meldungen und die Schwelle der aktuellen Fragen', () => {
  /** Zwei registrierte Konten melden die Frage; zusammen haben sie genug Gewicht für eine Sperre. */
  async function reportByTwo(questionId: string): Promise<boolean> {
    let locked = false;
    for (let i = 0; i < 2; i++) {
      const id = await makeUser(deps.db, 'player');
      await deps.db.query('INSERT INTO seen_questions (account_id, question_id) VALUES ($1, $2)', [id, questionId]);
      locked = (await reportQuestion(deps, id, questionId, 'wrong_answer')).locked;
    }
    return locked;
  }

  it('sperrt nicht, wenn die Kategorie dadurch unter ihre Schwelle an frischen Fragen fiele', async () => {
    await seedNews(NEWS_MIN_FRESH_QUESTIONS);
    const qid = await freshNewsQuestionId();
    expect(await reportByTwo(qid)).toBe(false);
    expect((await deps.db.query('SELECT status FROM questions WHERE id = $1', [qid])).rows[0]!.status).toBe('approved');
  });

  it('sperrt, solange danach noch genug frische Fragen bleiben', async () => {
    await seedNews(NEWS_MIN_FRESH_QUESTIONS + 1);
    expect(await reportByTwo(await freshNewsQuestionId())).toBe(true);
  });

  it('zählt abgelaufene Fragen nicht zu den Fragen, die bleiben', async () => {
    await seedNews(NEWS_MIN_FRESH_QUESTIONS, 20);
    expect(await reportByTwo(await freshNewsQuestionId())).toBe(false);
  });
});

describe('Wochenausgaben übernehmen', () => {
  const edition = (date: string, texts: string[], over: Record<string, unknown> = {}) => ({
    edition: date,
    language: 'de',
    source: 'KI-erzeugt aus Nachrichtenquellen',
    questions: texts.map((text) => ({
      category: NEWS_CATEGORY_ID,
      text,
      correct: 'Richtig',
      wrong: ['Falsch 1', 'Falsch 2', 'Falsch 3'],
      source: 'Deutschlandfunk, 14. Dezember 2026 https://www.deutschlandfunk.de/x-100.html',
    })),
    ...over,
  });

  const feed = (files: Record<string, unknown>): { fetchText: FetchText; calls: string[] } => {
    const calls: string[] = [];
    return {
      calls,
      fetchText: async (url) => {
        calls.push(url);
        if (url === 'https://news.example/index.json') return JSON.stringify({ files: Object.keys(files) });
        const file = files[url.replace('https://news.example/', '')];
        if (file === undefined) throw new Error(`${url}: HTTP 404`);
        return JSON.stringify(file);
      },
    };
  };

  beforeEach(async () => {
    await deps.db.query("INSERT INTO categories (id, name, position) VALUES ('aktuelles', 'Aktuelles (KI)', 13)");
  });

  it('importiert freigegeben, als KI-Herkunft, mit Ablauf sechs Wochen nach dem Datum der Ausgabe', async () => {
    const f = feed({ '2026-01-01.json': edition('2026-01-01', ['Was geschah am ersten Tag des Jahres?', 'Was geschah am zweiten Tag des Jahres?']) });
    const r = await importNewsEditions(deps.db, 'https://news.example', { ...f, now: () => T0 });
    expect(r).toEqual([{ file: '2026-01-01.json', imported: 2, duplicates: 0, invalid: [] }]);
    const { rows } = await deps.db.query("SELECT status, origin, expires_at, language FROM questions WHERE category_id = 'aktuelles'");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ status: 'approved', origin: 'ai', language: 'de' });
    expect(new Date(rows[0]!.expires_at)).toEqual(newsExpiry('2026-01-01'));
    expect(newsExpiry('2026-01-01').getTime()).toBe(Date.parse('2026-01-01T00:00:00Z') + NEWS_LIFETIME_DAYS * DAY);
  });

  it('übernimmt jede Datei nur einmal: Danach gehören die Fragen der Datenbank', async () => {
    const f = feed({ '2026-01-01.json': edition('2026-01-01', ['Was geschah am ersten Tag des Jahres?']) });
    await importNewsEditions(deps.db, 'https://news.example', { ...f, now: () => T0 });
    const admin = await makeUser(deps.db, 'admin');
    const id = (await deps.db.query<{ id: string }>("SELECT id FROM questions WHERE category_id = 'aktuelles' ORDER BY id")).rows[0]!.id;
    await adminSetQuestionStatus(deps, admin, id, 'removed');

    f.calls.length = 0;
    const again = await importNewsEditions(deps.db, 'https://news.example', { ...f, now: () => T0 });
    expect(again).toEqual([]);
    expect(f.calls).toEqual(['https://news.example/index.json']);
    expect((await deps.db.query("SELECT count(*)::int AS n FROM questions WHERE category_id = 'aktuelles'")).rows[0]!.n).toBe(1);
    expect((await deps.db.query('SELECT status FROM questions WHERE id = $1', [id])).rows[0]!.status).toBe('removed');
  });

  it('holt eine neue Ausgabe nach und lässt die alte in Ruhe', async () => {
    const files: Record<string, unknown> = { '2026-01-01.json': edition('2026-01-01', ['Was geschah am ersten Tag des Jahres?']) };
    await importNewsEditions(deps.db, 'https://news.example', { ...feed(files), now: () => T0 });
    files['2026-01-08.json'] = edition('2026-01-08', ['Was geschah in der zweiten Woche des Jahres?']);
    const r = await importNewsEditions(deps.db, 'https://news.example', { ...feed(files), now: () => new Date(T0.getTime() + 7 * DAY) });
    expect(r.map((x) => [x.file, x.imported])).toEqual([['2026-01-08.json', 1]]);
  });

  it('versucht eine fehlerhafte Datei beim nächsten Lauf erneut', async () => {
    const files: Record<string, unknown> = { '2026-01-01.json': edition('2026-01-01', ['Was geschah am ersten Tag des Jahres?'], { language: 'en' }) };
    const first = await importNewsEditions(deps.db, 'https://news.example', { ...feed(files), now: () => T0 });
    expect(first[0]!.error).toMatch(/nur auf Deutsch/);
    expect((await deps.db.query("SELECT count(*)::int AS n FROM questions WHERE category_id = 'aktuelles'")).rows[0]!.n).toBe(0);

    files['2026-01-01.json'] = edition('2026-01-01', ['Was geschah am ersten Tag des Jahres?']);
    const second = await importNewsEditions(deps.db, 'https://news.example', { ...feed(files), now: () => T0 });
    expect(second[0]!.imported).toBe(1);
  });

  it('lehnt Dateien ab, deren Datum oder Kategorien nicht stimmen', async () => {
    const wrongDate = edition('2026-01-02', ['Was geschah am ersten Tag des Jahres?']);
    const wrongCategory = edition('2026-01-03', ['Was geschah am dritten Tag des Jahres?']);
    wrongCategory.questions[0]!.category = 'sport';
    const r = await importNewsEditions(deps.db, 'https://news.example', {
      ...feed({ '2026-01-01.json': wrongDate, '2026-01-03.json': wrongCategory }),
      now: () => T0,
    });
    expect(r.map((x) => x.error)).toEqual([expect.stringMatching(/"edition" muss 2026-01-01 sein/), expect.stringMatching(/Kategorie "aktuelles"/)]);
    expect((await deps.db.query("SELECT count(*)::int AS n FROM questions WHERE category_id = 'aktuelles'")).rows[0]!.n).toBe(0);
  });

  it('übernimmt keine Fragen aus einer Ausgabe, die schon abgelaufen ist, und vermerkt sie als erledigt', async () => {
    const f = feed({ '2025-10-01.json': edition('2025-10-01', ['Was geschah am ersten Oktobertag des Vorjahres?']) });
    const r = await importNewsEditions(deps.db, 'https://news.example', { ...f, now: () => T0 });
    expect(r[0]).toMatchObject({ file: '2025-10-01.json', imported: 0, expired: true });
    expect(await importNewsEditions(deps.db, 'https://news.example', { ...f, now: () => T0 })).toEqual([]);
  });

  it('ignoriert Einträge im Index, die keine Ausgabe sind', async () => {
    const f = { fetchText: async () => JSON.stringify({ files: ['../geheim.json', 'x.json', 42] }) };
    expect(await importNewsEditions(deps.db, 'https://news.example', { ...f, now: () => T0 })).toEqual([]);
  });

  it('akzeptiert nur https (lokal auch http) als Quelle', () => {
    expect(parseNewsUrl('https://raw.example/news/')).toBe('https://raw.example/news');
    expect(parseNewsUrl('http://localhost:8080/news')).toBe('http://localhost:8080/news');
    expect(() => parseNewsUrl('http://raw.example/news')).toThrow(/https/);
    expect(() => parseNewsUrl('kein url')).toThrow(/gültige Adresse/);
  });
});

describe('Aktuelle Fragen pflegen', () => {
  it('nimmt keine eingereichten Fragen an', async () => {
    await seedNews(1);
    const author = await makeUser(deps.db, 'author');
    await expect(
      submitQuestion(deps, author, NEWS_CATEGORY_ID, { text: 'Wer wurde gestern Kanzler?', answers: ['A', 'B', 'C', 'D'], correctIndex: 0 }),
    ).rejects.toMatchObject({ name: 'QuestionError', code: 'forbidden' });
  });

  it('sperrt die Frage, wenn jemand eine Korrektur vorschlägt, und legt den Vorschlag ins Review', async () => {
    await seedNews(1);
    const author = await makeUser(deps.db, 'author');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const id = (await deps.db.query<{ id: string }>("SELECT id FROM questions WHERE category_id = 'aktuelles' ORDER BY id")).rows[0]!.id;
    const r = await submitCorrection(deps, author, id, { text: 'Wer wurde gestern Kanzler?', answers: ['A', 'B', 'C', 'D'], correctIndex: 1 });
    expect(r).toEqual({ contributionId: null, locked: true });
    expect((await deps.db.query('SELECT status FROM questions WHERE id = $1', [id])).rows[0]!.status).toBe('locked');
    expect((await deps.db.query('SELECT count(*)::int AS n FROM contributions')).rows[0]!.n).toBe(0);

    const queue = await getReviewQueue(deps, reviewer);
    const item = queue.reportedQuestions.find((q) => q.questionId === id);
    expect(item?.locked).toBe(true);
    expect(item?.comments).toEqual([{ reason: 'wrong_answer', text: 'Korrekturvorschlag: Wer wurde gestern Kanzler? | A | [B] | C | D' }]);
    expect(item?.content.source).toContain('https://example.org/a');
  });

  it('sperrt nicht, wenn die Kategorie dadurch unter ihre Schwelle an frischen Fragen fiele, legt den Vorschlag aber ins Review', async () => {
    await seedNews(NEWS_MIN_FRESH_QUESTIONS);
    const author = await makeUser(deps.db, 'author');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const id = await freshNewsQuestionId();
    const r = await submitCorrection(deps, author, id, { text: 'Wer wurde gestern Kanzler?', answers: ['A', 'B', 'C', 'D'], correctIndex: 1 });
    expect(r).toEqual({ contributionId: null, locked: false });
    expect((await deps.db.query('SELECT status FROM questions WHERE id = $1', [id])).rows[0]!.status).toBe('approved');

    const item = (await getReviewQueue(deps, reviewer)).reportedQuestions.find((q) => q.questionId === id);
    expect(item).toMatchObject({ locked: false, reportCount: 1 });
    expect(item?.comments[0]!.text).toContain('Korrekturvorschlag: Wer wurde gestern Kanzler?');
  });

  it('sperrt, solange nach der Sperre noch genug frische Fragen bleiben', async () => {
    await seedNews(NEWS_MIN_FRESH_QUESTIONS + 1);
    const author = await makeUser(deps.db, 'author');
    const id = await freshNewsQuestionId();
    const r = await submitCorrection(deps, author, id, { text: 'Wer wurde gestern Kanzler?', answers: ['A', 'B', 'C', 'D'], correctIndex: 1 });
    expect(r).toEqual({ contributionId: null, locked: true });
  });

  it('prüft eine unveränderte Korrektur wie sonst und lässt proposeCorrection hier nicht zu', async () => {
    await seedNews(1);
    const author = await makeUser(deps.db, 'author');
    const id = (await deps.db.query<{ id: string }>("SELECT id FROM questions WHERE category_id = 'aktuelles' ORDER BY id")).rows[0]!.id;
    const same = { text: 'Aktuelle Frage 0?', answers: ['A', 'B', 'C', 'D'], correctIndex: 0 };
    await expect(submitCorrection(deps, author, id, same)).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(proposeCorrection(deps, author, id, { ...same, correctIndex: 1 })).rejects.toMatchObject({ code: 'forbidden' });
    expect((await deps.db.query('SELECT status FROM questions WHERE id = $1', [id])).rows[0]!.status).toBe('approved');
  });
});
