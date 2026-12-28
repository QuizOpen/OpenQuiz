import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { createFriendGame, joinFriendGame, type GameDeps } from '../src/games';
import { adminQuestionStats, adminStatsOverview, loadQuestionStats, type StatsDeps } from '../src/stats';
import { CATEGORY_IDS, MIGRATIONS_DIR, T0, createTestEnv, makeAccount, makeUser, playFriendGame, playOut, seedQuestions, type TestEnv } from './helpers';

const DAY = 86_400_000;

let env: TestEnv;
let games: GameDeps;
let stats: StatsDeps;

beforeEach(async () => {
  env = await createTestEnv();
  games = env.services.games;
  stats = env.services.stats;
  await seedQuestions(stats.db);
});

const db = () => stats.db;

async function someQuestion(): Promise<{ id: string; correctIndex: number }> {
  const { rows } = await db().query<{ id: string; correct_index: number }>(
    `SELECT q.id, v.correct_index FROM questions q JOIN question_versions v ON v.question_id = q.id
      WHERE q.category_id = 'sport' ORDER BY q.id LIMIT 1`,
  );
  return { id: rows[0]!.id, correctIndex: rows[0]!.correct_index };
}

/** Partie als Rahmen für direkt eingetragene Antworten. */
async function frameGame(mode: 'friend' | 'random', a: string | null, b: string | null): Promise<string> {
  const { rows } = await db().query<{ id: string }>(
    `INSERT INTO games (mode, status, player0_id, player1_id, state) VALUES ($1, 'finished', $2, $3, '{}'::jsonb) RETURNING id`,
    [mode, a, b],
  );
  return rows[0]!.id;
}

interface Answer {
  questionId: string;
  account?: string | null;
  mode?: 'friend' | 'random';
  elo?: number | null;
  choice: number | null;
  correct: boolean;
  at?: Date;
  gameId?: string;
}

async function logAnswer(a: Answer): Promise<void> {
  const gameId = a.gameId ?? (await frameGame(a.mode ?? 'random', a.account ?? null, null));
  await db().query(
    `INSERT INTO answer_log (game_id, round_index, question_index, slot, question_id, version, category_id,
                             account_id, mode, elo, choice, correct, elapsed_ms, answered_at)
     VALUES ($1, 0, 0, 0, $2, 1, 'sport', $3, $4, $5, $6, $7, 5000, $8)`,
    [gameId, a.questionId, a.account ?? null, a.mode ?? 'random', a.elo ?? null, a.choice, a.correct, a.at ?? T0],
  );
}

describe('Protokoll beim Spielen', () => {
  it('schreibt jede Antwort und jede Kategoriewahl einer Partie mit Fassung und Elo', async () => {
    const a = await makeAccount(db(), { elo: 1200 });
    const b = await makeAccount(db(), { elo: 900 });
    const gameId = await playFriendGame(games, a, b, [true, false]);

    const { rows } = await db().query<Record<string, any>>(
      `SELECT account_id, mode, elo, version, correct, choice FROM answer_log WHERE game_id = $1`,
      [gameId],
    );
    expect(rows).toHaveLength(36);
    expect(rows.filter((r) => r.account_id === a).every((r) => r.correct && r.elo === 1200 && r.choice !== null)).toBe(true);
    expect(rows.filter((r) => r.account_id === b).every((r) => !r.correct && r.elo === 900)).toBe(true);
    expect(rows.every((r) => r.mode === 'friend' && r.version === 1)).toBe(true);

    const picks = await db().query<{ offered: string[]; chosen: string }>('SELECT offered, chosen FROM category_picks WHERE game_id = $1', [gameId]);
    expect(picks.rows).toHaveLength(6);
    expect(picks.rows.every((p) => p.offered.length === 3 && p.offered[0] === p.chosen)).toBe(true);
  });

  it('erzeugt aus den gespeicherten Partien dasselbe Protokoll wie beim Spielen (Migration)', async () => {
    const a = await makeAccount(db());
    const b = await makeAccount(db());
    await playFriendGame(games, a, b, [true, false]);
    const columns = 'game_id, round_index, question_index, slot, question_id, version, category_id, account_id, mode, choice, correct, elapsed_ms';
    const live = await db().query(`SELECT ${columns} FROM answer_log ORDER BY 1, 2, 3, 4`);
    const livePicks = await db().query('SELECT game_id, round_index, mode, offered, chosen FROM category_picks ORDER BY 1, 2');

    await db().exec('TRUNCATE answer_log, category_picks');
    const migration = readFileSync(join(MIGRATIONS_DIR, '0014_answer_log.sql'), 'utf8');
    const backfill = migration
      .split(/;\s*\n/)
      .map((s) => s.replace(/^(\s*--[^\n]*\n)*/g, '').trim())
      .filter((s) => s.startsWith('INSERT INTO'));
    expect(backfill).toHaveLength(2);
    for (const sql of backfill) await db().exec(sql);

    expect((await db().query(`SELECT ${columns} FROM answer_log ORDER BY 1, 2, 3, 4`)).rows).toEqual(live.rows);
    expect((await db().query('SELECT game_id, round_index, mode, offered, chosen FROM category_picks ORDER BY 1, 2')).rows).toEqual(livePicks.rows);
  });

  it('behält die Antworten gelöschter Gäste anonym', async () => {
    const guest = await makeAccount(db(), { guest: true });
    const q = await someQuestion();
    await logAnswer({ questionId: q.id, account: guest, choice: q.correctIndex, correct: true });
    await db().query('DELETE FROM accounts WHERE id = $1', [guest]);
    const { rows } = await db().query('SELECT account_id FROM answer_log');
    expect(rows).toEqual([{ account_id: null }]);
  });
});

describe('Statistik einer Frage', () => {
  it('zählt Trefferquote, Zeitabläufe und gewählte Antworten der aktuellen Fassung', async () => {
    const q = await someQuestion();
    const wrong = (q.correctIndex + 1) % 4;
    await logAnswer({ questionId: q.id, choice: q.correctIndex, correct: true });
    await logAnswer({ questionId: q.id, choice: q.correctIndex, correct: true });
    await logAnswer({ questionId: q.id, choice: wrong, correct: false });
    await logAnswer({ questionId: q.id, choice: null, correct: false });

    const s = (await loadQuestionStats(db(), [q.id])).get(q.id)!;
    expect(s.current).toMatchObject({ version: 1, answers: 4, correct: 2, rate: 0.5, timeouts: 1, avgMs: 5000, enough: false, suspicious: false });
    expect(s.current.choices[q.correctIndex]).toBe(2);
    expect(s.current.choices[wrong]).toBe(1);
    expect(s.allVersions).toEqual({ answers: 4, correct: 2, rate: 0.5 });
  });

  it('markiert eine Fassung, deren falsche Antwort beliebter ist, erst ab der Mindestmenge', async () => {
    await db().query(`INSERT INTO settings (key, value) VALUES ('stats', '{"minAnswers": 4}')`);
    const q = await someQuestion();
    const wrong = (q.correctIndex + 1) % 4;
    for (let i = 0; i < 3; i++) await logAnswer({ questionId: q.id, choice: wrong, correct: false });
    expect((await loadQuestionStats(db(), [q.id])).get(q.id)!.current.suspicious).toBe(false);
    await logAnswer({ questionId: q.id, choice: q.correctIndex, correct: true });
    expect((await loadQuestionStats(db(), [q.id])).get(q.id)!.current).toMatchObject({ enough: true, suspicious: true });
  });

  it('misst die Trennschärfe als Trefferquote der stärkeren minus der schwächeren Hälfte', async () => {
    await db().query(`INSERT INTO settings (key, value) VALUES ('stats', '{"minAnswers": 4}')`);
    const q = await someQuestion();
    // Starke Spieler (Elo 1300) treffen, schwache (Elo 800) zur Hälfte.
    for (const [elo, correct] of [[1300, true], [1300, true], [800, true], [800, false]] as const) {
      await logAnswer({ questionId: q.id, elo, choice: correct ? q.correctIndex : null, correct });
    }
    await logAnswer({ questionId: q.id, elo: null, choice: null, correct: false });
    expect((await loadQuestionStats(db(), [q.id])).get(q.id)!.current.discrimination).toBeCloseTo(0.5);
  });

  it('listet Fragen nach Trefferquote nur für Admins, standardmäßig ab der Mindestmenge', async () => {
    await db().query(`INSERT INTO settings (key, value) VALUES ('stats', '{"minAnswers": 2}')`);
    const admin = await makeUser(db(), 'admin');
    const player = await makeUser(db(), 'player');
    const { rows } = await db().query<{ id: string; correct_index: number }>(
      `SELECT q.id, v.correct_index FROM questions q JOIN question_versions v ON v.question_id = q.id
        WHERE q.category_id = 'sport' ORDER BY q.id LIMIT 3`,
    );
    const [easy, hard, few] = rows;
    for (const correct of [true, true]) await logAnswer({ questionId: easy!.id, choice: easy!.correct_index, correct });
    for (const correct of [true, false]) await logAnswer({ questionId: hard!.id, choice: correct ? hard!.correct_index : null, correct });
    await logAnswer({ questionId: few!.id, choice: null, correct: false });

    await expect(adminQuestionStats(stats, player)).rejects.toMatchObject({ code: 'forbidden' });
    const list = await adminQuestionStats(stats, admin, { sort: 'rate_asc' });
    expect(list.total).toBe(2);
    expect(list.questions.map((r) => r.questionId)).toEqual([hard!.id, easy!.id]);
    const all = await adminQuestionStats(stats, admin, { sort: 'rate_asc', includeFew: true });
    expect(all.questions.map((r) => r.questionId)).toEqual([few!.id, hard!.id, easy!.id]);
  });
});

describe('Übersicht', () => {
  it('bildet den Median der Spieler aus Zufallspartien im Zeitraum, ab der Mindestzahl an Partien', async () => {
    const admin = await makeUser(db(), 'admin');
    const q = await someQuestion();
    const play = async (account: string, results: boolean[], mode: 'friend' | 'random' = 'random', at = T0) => {
      for (const correct of results) {
        await logAnswer({ questionId: q.id, account, mode, correct, choice: correct ? q.correctIndex : null, at });
      }
    };
    const [p1, p2, p3, rare, friendOnly, old] = await Promise.all([1, 2, 3, 4, 5, 6].map(() => makeAccount(db())));
    await play(p1!, [true, true, true]); // 100 %
    await play(p2!, [true, true, false]); // 67 %
    await play(p3!, [true, false, false]); // 33 %
    await play(rare!, [false, false]); // nur 2 Partien: zählt nicht
    await play(friendOnly!, [false, false, false], 'friend');
    await play(old!, [false, false, false], 'random', new Date(T0.getTime() - 40 * DAY));

    const o = await adminStatsOverview(stats, admin);
    expect(o.players.counted).toBe(3);
    expect(o.players.median).toBeCloseTo(2 / 3);
    expect(o.answers.find((m) => m.mode === 'friend')).toMatchObject({ answers: 3, rate: 0, timeouts: 3 });
    expect(o.answers.find((m) => m.mode === 'random')).toMatchObject({ answers: 11 });
    expect(o.topPlayers[0]).toMatchObject({ answers: 3, games: 3 });
  });

  it('zählt Antworten aus abgebrochenen Partien nicht für den Spieler', async () => {
    const admin = await makeUser(db(), 'admin');
    const q = await someQuestion();
    const account = await makeAccount(db());
    const gameId = await frameGame('random', account, null);
    await db().query("UPDATE games SET status = 'cancelled' WHERE id = $1", [gameId]);
    await logAnswer({ questionId: q.id, account, gameId, correct: true, choice: q.correctIndex });
    expect((await adminStatsOverview(stats, admin)).topPlayers).toEqual([]);
  });

  it('zählt, wie oft eine angebotene Kategorie gewählt wird', async () => {
    const admin = await makeUser(db(), 'admin');
    const a = await makeAccount(db());
    const b = await makeAccount(db());
    await playFriendGame(games, a, b, [true, true]);
    const o = await adminStatsOverview(stats, admin, { language: 'de' });
    const picks = await db().query<{ offered: string[]; chosen: string }>('SELECT offered, chosen FROM category_picks');
    for (const c of o.categories) {
      expect(c.offered).toBe(picks.rows.filter((p) => p.offered.includes(c.id)).length);
      expect(c.chosen).toBe(picks.rows.filter((p) => p.chosen === c.id).length);
    }
    expect(o.categories.reduce((s, c) => s + c.chosen, 0)).toBe(6);
  });

  it('zählt Schätzantworten je Kategorie mit, ohne ihnen eine Trefferquote zu geben', async () => {
    const admin = await makeUser(db(), 'admin');
    const q = await someQuestion();
    await logAnswer({ questionId: q.id, correct: false, choice: null });
    await db().query("UPDATE answer_log SET duel = 'estimate', estimate = 5");
    const sport = async () => (await adminStatsOverview(stats, admin)).categories.find((c) => c.id === 'sport');
    expect(await sport()).toMatchObject({ answers: 1, rate: null });

    // Gemischt zählt die Trefferquote nur die Antworten, bei denen „richtig“ etwas heißt.
    await logAnswer({ questionId: q.id, correct: true, choice: q.correctIndex });
    expect(await sport()).toMatchObject({ answers: 2, rate: 1 });
  });

  it('nennt je Kategorie die Fragen, die jetzt im Spiel sind, in der gewählten Sprache', async () => {
    const admin = await makeUser(db(), 'admin');
    await seedQuestions(db(), 2, CATEGORY_IDS, 'en');
    const count = async (language?: string) => (await adminStatsOverview(stats, admin, { language })).categories.find((c) => c.id === 'sport')!.questions;
    const de = await count('de');
    expect(await count('en')).toBe(2);
    expect(await count()).toBe(de + 2);

    // Gesperrte und abgelaufene Fragen sind nicht im Spiel.
    const { rows } = await db().query<{ id: string }>("SELECT id FROM questions WHERE category_id = 'sport' AND language = 'de' ORDER BY id LIMIT 2");
    await db().query("UPDATE questions SET status = 'locked' WHERE id = $1", [rows[0]!.id]);
    await db().query('UPDATE questions SET expires_at = $2 WHERE id = $1', [rows[1]!.id, new Date(T0.getTime() - DAY)]);
    expect(await count('de')).toBe(de - 2);
  });

  it('filtert nach der Sprache der Partie, nicht nach der Kategorie (die alle Sprachen teilen)', async () => {
    const admin = await makeUser(db(), 'admin');
    await seedQuestions(db(), 8, CATEGORY_IDS, 'en');
    const [a, b, c, d] = await Promise.all([1, 2, 3, 4].map(() => makeAccount(db())));
    const german = await playFriendGame(games, a!, b!, [true, true]);
    const { inviteCode } = await createFriendGame(games, d!, 'en');
    const { gameId: english } = await joinFriendGame(games, inviteCode, c!);
    await playOut(games, english, [c!, d!], [false, false]);

    for (const [language, gameId, players, correct] of [
      ['de', german, [a, b], 1],
      ['en', english, [c, d], 0],
    ] as const) {
      const o = await adminStatsOverview(stats, admin, { language });
      expect(o.answers).toEqual([{ mode: 'friend', answers: 36, rate: correct, timeouts: 0 }]);
      expect(o.topPlayers.map((p) => p.id).sort()).toEqual([...players].sort());
      expect(o.categories).toHaveLength(CATEGORY_IDS.length);
      expect(o.categories.reduce((s, x) => s + x.answers, 0)).toBe(36);

      // Angeboten und gewählt zählen nur die Partien der Sprache.
      const picks = await db().query<{ offered: string[]; chosen: string }>('SELECT offered, chosen FROM category_picks WHERE game_id = $1', [gameId]);
      for (const x of o.categories) {
        expect(x.offered).toBe(picks.rows.filter((p) => p.offered.includes(x.id)).length);
        expect(x.chosen).toBe(picks.rows.filter((p) => p.chosen === x.id).length);
      }
    }

    // Ohne Filter zählen beide Sprachen zusammen.
    const all = await adminStatsOverview(stats, admin);
    expect(all.categories.reduce((s, x) => s + x.answers, 0)).toBe(72);
    expect(all.categories.reduce((s, x) => s + x.offered, 0)).toBe(36);
    expect(all.categories.reduce((s, x) => s + x.chosen, 0)).toBe(12);
  });
});
