import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { GameState } from '@openquiz/core';
import { chooseCategory, createFriendGame, joinFriendGame, type GameDeps } from '../src/games';
import { MIGRATIONS_DIR, createTestEnv, makeAccount, playFriendGame, seedQuestions, type TestEnv } from './helpers';

let env: TestEnv;
let games: GameDeps;

beforeEach(async () => {
  env = await createTestEnv();
  games = env.services.games;
});

const db = () => games.db;

/** Setzt die Zähler der aktuellen Fassung einer Frage direkt (Antworten, davon richtig). */
async function tally(questionId: string, answers: number, correct: number): Promise<void> {
  await db().query(
    `INSERT INTO answer_tallies (question_id, version, answers, correct) VALUES ($1, 1, $2, $3)
     ON CONFLICT (question_id, version) DO UPDATE SET answers = $2, correct = $3`,
    [questionId, answers, correct],
  );
}

async function questionsOf(categoryId: string): Promise<string[]> {
  const { rows } = await db().query<{ id: string }>('SELECT id FROM questions WHERE category_id = $1 ORDER BY id', [categoryId]);
  return rows.map((r) => r.id);
}

/** Startet eine Freundespartie und lässt den Wählenden der ersten Runde `categoryId` nehmen, falls angeboten. */
async function firstRound(): Promise<{ state: GameState; categoryId: string }> {
  const a = await makeAccount(db());
  const b = await makeAccount(db());
  // b lädt ein, a nimmt an und wählt zuerst.
  const { inviteCode } = await createFriendGame(games, b);
  const { gameId } = await joinFriendGame(games, inviteCode, a);
  const { rows } = await db().query<{ state: GameState }>('SELECT state FROM games WHERE id = $1', [gameId]);
  const categoryId = rows[0]!.state.rounds[0]!.categoryChoices[0]!;
  await chooseCategory(games, gameId, a, categoryId);
  const after = await db().query<{ state: GameState }>('SELECT state FROM games WHERE id = $1', [gameId]);
  return { state: after.rows[0]!.state, categoryId };
}

describe('Zähler je Fassung', () => {
  beforeEach(async () => seedQuestions(db()));

  it('stimmen nach einer Partie mit dem Antwortprotokoll überein', async () => {
    await playFriendGame(games, await makeAccount(db()), await makeAccount(db()), [true, false]);
    const fromLog = await db().query(
      `SELECT question_id, version, count(*)::int AS answers, (count(*) FILTER (WHERE correct))::int AS correct
         FROM answer_log GROUP BY 1, 2 ORDER BY 1, 2`,
    );
    const tallies = await db().query('SELECT question_id, version, answers, correct FROM answer_tallies ORDER BY 1, 2');
    expect(tallies.rows).toHaveLength(18);
    expect(tallies.rows).toEqual(fromLog.rows);
  });

  it('werden von der Migration aus dem Protokoll befüllt', async () => {
    await playFriendGame(games, await makeAccount(db()), await makeAccount(db()), [true, true]);
    const live = await db().query('SELECT question_id, version, answers, correct FROM answer_tallies ORDER BY 1, 2');
    await db().exec('TRUNCATE answer_tallies');
    const migration = readFileSync(join(MIGRATIONS_DIR, '0015_answer_tallies.sql'), 'utf8');
    const backfill = migration.slice(migration.indexOf('INSERT INTO answer_tallies'));
    await db().exec(backfill);
    expect((await db().query('SELECT question_id, version, answers, correct FROM answer_tallies ORDER BY 1, 2')).rows).toEqual(live.rows);
  });
});

describe('Fragenauswahl nach Bändern', () => {
  beforeEach(async () => seedQuestions(db(), 9));

  it('nimmt je eine leichte, mittlere und schwere Frage', async () => {
    // In jeder Kategorie: drei leichte (95 %), drei schwere (25 %), drei ohne genug Antworten (mittel).
    const band = new Map<string, string>();
    const { rows } = await db().query<{ category_id: string }>('SELECT DISTINCT category_id FROM questions');
    for (const { category_id } of rows) {
      const ids = await questionsOf(category_id);
      for (const id of ids.slice(0, 3)) {
        await tally(id, 20, 19);
        band.set(id, 'easy');
      }
      for (const id of ids.slice(3, 6)) {
        await tally(id, 20, 5);
        band.set(id, 'hard');
      }
      for (const id of ids.slice(6)) {
        await tally(id, 5, 5); // unter der Mindestmenge: mittel
        band.set(id, 'medium');
      }
    }
    for (let i = 0; i < 4; i++) {
      const { state } = await firstRound();
      expect(state.rounds[0]!.questions.map((q) => band.get(q.id)).sort()).toEqual(['easy', 'hard', 'medium']);
    }
  });

  it('übernimmt die Grenzen aus den Einstellungen', async () => {
    // Je Kategorie drei Fragen mit 95 %, drei mit 85 %, drei mit 30 %.
    const rate = new Map<string, number>();
    const { rows } = await db().query<{ category_id: string }>('SELECT DISTINCT category_id FROM questions');
    for (const { category_id } of rows) {
      const ids = await questionsOf(category_id);
      for (const [i, id] of ids.entries()) {
        const correct = [19, 17, 6][Math.floor(i / 3)]!;
        await tally(id, 20, correct);
        rate.set(id, correct * 5);
      }
    }
    const rates = async () => (await firstRound()).state.rounds[0]!.questions.map((q) => rate.get(q.id)!).sort();

    // Standard (leicht über 80 %): 95 und 85 sind leicht, mittel ist leer und weicht auf schwer aus.
    const standard = await rates();
    expect(standard.filter((r) => r === 30)).toHaveLength(2);

    // Leicht erst über 90 %: 85 % ist mittel, jede Runde hat 95, 85 und 30.
    await db().query(`INSERT INTO settings (key, value) VALUES ('balancing', '{"easyAbove": 0.9}')`);
    expect(await rates()).toEqual([30, 85, 95]);
  });
});
