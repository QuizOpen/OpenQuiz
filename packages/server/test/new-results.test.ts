import { beforeEach, describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '@openquiz/core';
import { createFriendGame, forfeitGame, joinFriendGame, listGames, markResultSeen, processInactivity, type GameDeps } from '../src/games';
import { createTestEnv, makeAccount, playFriendGame, playOut, seedQuestions, type TestEnv } from './helpers';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let env: TestEnv;
let deps: GameDeps;

beforeEach(async () => {
  env = await createTestEnv();
  deps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
  await seedQuestions(deps.db);
});

const newResult = async (accountId: string, gameId: string) => (await listGames(deps, accountId)).find((g) => g.id === gameId)?.newResult;

async function players(): Promise<[string, string]> {
  return [await makeAccount(deps.db), await makeAccount(deps.db)];
}

async function runningGame() {
  const [a, b] = await players();
  const { inviteCode } = await createFriendGame(deps, b);
  const { gameId } = await joinFriendGame(deps, inviteCode, a);
  return { a, b, gameId };
}

describe('Neue Ergebnisse', () => {
  it('ist für beide neu, bis der jeweilige Spieler es gesehen hat', async () => {
    const [a, b] = await players();
    const gameId = await playFriendGame(deps, a, b, [true, false]);
    expect(await newResult(a, gameId)).toBe(true);
    expect(await newResult(b, gameId)).toBe(true);
    await markResultSeen(deps, gameId, a);
    expect(await newResult(a, gameId)).toBe(false);
    expect(await newResult(b, gameId)).toBe(true);
    await markResultSeen(deps, gameId, b);
    expect(await newResult(b, gameId)).toBe(false);
  });

  it('gilt auch nach einer Aufgabe', async () => {
    const { a, b, gameId } = await runningGame();
    await forfeitGame(deps, gameId, a);
    expect(await newResult(b, gameId)).toBe(true);
  });

  it('merkt sich nichts, solange die Partie läuft', async () => {
    const { a, b, gameId } = await runningGame();
    expect(await newResult(a, gameId)).toBe(false);
    await markResultSeen(deps, gameId, b);
    await forfeitGame(deps, gameId, a);
    expect(await newResult(b, gameId)).toBe(true);
  });

  it('gibt es nicht bei abgebrochenen Partien', async () => {
    const { a, b, gameId } = await runningGame();
    await playOut(deps, gameId, [a, b], [true, true], 1);
    env.clock.advance((GAME_CONFIG.forfeitAfterHours + 1) * HOUR);
    await processInactivity(deps);
    expect((await listGames(deps, b)).find((g) => g.id === gameId)).toMatchObject({ status: 'cancelled', newResult: false });
  });

  it('ist nach sieben Tagen nicht mehr neu', async () => {
    const [a, b] = await players();
    const gameId = await playFriendGame(deps, a, b, [true, false]);
    env.clock.advance(7 * DAY - HOUR);
    expect(await newResult(a, gameId)).toBe(true);
    env.clock.advance(2 * HOUR);
    expect(await newResult(a, gameId)).toBe(false);
  });

  it('lässt nur Mitspieler ein Ergebnis als gesehen melden', async () => {
    const [a, b] = await players();
    const gameId = await playFriendGame(deps, a, b, [true, false]);
    await expect(markResultSeen(deps, gameId, await makeAccount(deps.db))).rejects.toMatchObject({ code: 'forbidden' });
  });
});
