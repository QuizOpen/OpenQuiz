import { masteryTier } from '@openquiz/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { getGame, type GameDeps } from '../src/games';
import { createTestEnv, makeAccount, playFriendGame, seedQuestions, type TestEnv } from './helpers';

let env: TestEnv;
let deps: GameDeps;

beforeEach(async () => {
  env = await createTestEnv();
  deps = env.services.games;
  // Drei Kategorien: Wer alles weiß, hat nach wenigen Partien in jeder mindestens 25 richtige Antworten.
  await seedQuestions(deps.db, 60, ['natur', 'sport', 'musik']);
});

const account = () => makeAccount(deps.db);

const masteryXpOf = async (id: string) =>
  (await deps.db.query<{ amount: number }>("SELECT amount FROM xp_events WHERE account_id = $1 AND reason = 'mastery'", [id])).rows.map((r) => r.amount);

/** Kategorien, in denen das Konto laut Protokoll mindestens Bronze hat. */
const bronze = async (id: string) =>
  (await deps.db.query<{ category_id: string; correct: number }>(
    'SELECT category_id, count(*)::int AS correct FROM answer_log WHERE account_id = $1 AND correct GROUP BY category_id ORDER BY category_id',
    [id],
  )).rows.filter((r) => masteryTier(r.correct) >= 1).map((r) => r.category_id);

describe('Meisterschaft beim Partie-Ende', () => {
  it('gibt für jede neu erreichte Stufe einmal XP und nennt sie beim Ergebnis dieser Partie', async () => {
    const a = await account();
    const b = await account();
    const announced: string[] = [];
    for (let i = 0; i < 5; i++) {
      const before = await bronze(a);
      const gameId = await playFriendGame(deps, a, b, [true, false]);
      const fresh = (await bronze(a)).filter((c) => !before.includes(c));
      expect((await getGame(deps, gameId, a)).mastery).toEqual(fresh.map((categoryId) => ({ categoryId, tier: 1, xp: 50 })));
      expect((await getGame(deps, gameId, b)).mastery).toEqual([]);
      announced.push(...fresh);
    }
    // Wenigstens eine Stufe wurde erreicht, keine zweimal gemeldet, und jede brachte 50 XP.
    expect(announced.length).toBeGreaterThan(0);
    expect(new Set(announced).size).toBe(announced.length);
    expect(await masteryXpOf(a)).toEqual(announced.map(() => 50));
    expect(await masteryXpOf(b)).toEqual([]);
  });

  it('zählt die XP zum Kontostand', async () => {
    const a = await account();
    const b = await account();
    for (let i = 0; i < 3; i++) await playFriendGame(deps, a, b, [true, false]);
    expect((await masteryXpOf(a)).length).toBeGreaterThan(0);
    const { rows } = await deps.db.query<{ xp: number; events: number }>(
      'SELECT xp, (SELECT sum(amount) FROM xp_events WHERE account_id = $1)::int AS events FROM accounts WHERE id = $1',
      [a],
    );
    expect(rows[0]!.xp).toBe(rows[0]!.events);
  });
});
