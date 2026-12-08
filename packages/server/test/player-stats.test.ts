import { beforeEach, describe, expect, it } from 'vitest';
import { createFriendGame, forfeitGame, joinFriendGame, type GameDeps } from '../src/games';
import { getPlayerStats, OPPONENT_LIST_LIMIT, rankOpponents, type OpponentTally } from '../src/progression';
import { createTestEnv, makeAccount, playFriendGame, seedQuestions, type TestEnv } from './helpers';

let env: TestEnv;
let deps: GameDeps;

beforeEach(async () => {
  env = await createTestEnv();
  deps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
  await seedQuestions(deps.db);
});

const nickname = async (id: string) =>
  (await deps.db.query<{ nickname: string }>('SELECT nickname FROM accounts WHERE id = $1', [id])).rows[0]!.nickname;

describe('Statistik eines Spielers', () => {
  it('ist ohne beendete Partie leer', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await createFriendGame(deps, a); // offene Einladung zählt nicht
    const { inviteCode } = await createFriendGame(deps, a);
    await joinFriendGame(deps, inviteCode, b); // laufende Partie zählt nicht
    expect(await getPlayerStats(deps.db, a)).toEqual({ played: 0, won: 0, lost: 0, drawn: 0, mostWonAgainst: [], mostLostAgainst: [] });
  });

  it('zählt Siege, Niederlagen und Unentschieden aus beiden Plätzen der Partie', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await playFriendGame(deps, a, b, [true, false]); // a gewinnt als Platz 0
    await playFriendGame(deps, b, a, [true, false]); // a verliert als Platz 1
    await playFriendGame(deps, b, a, [false, true]); // a gewinnt als Platz 1
    await playFriendGame(deps, a, b, [true, true]); // Unentschieden

    const s = await getPlayerStats(deps.db, a);
    expect(s).toMatchObject({ played: 4, won: 2, lost: 1, drawn: 1 });
    const vsB = { accountId: b, nickname: await nickname(b), played: 4, won: 2, lost: 1, drawn: 1 };
    expect(s.mostWonAgainst).toEqual([expect.objectContaining(vsB)]);
    expect(s.mostLostAgainst).toEqual([expect.objectContaining(vsB)]);
    expect(await getPlayerStats(deps.db, b)).toMatchObject({ played: 4, won: 1, lost: 2, drawn: 1 });
  });

  it('wertet eine Aufgabe als Niederlage des Aufgebenden', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(deps, a);
    const { gameId } = await joinFriendGame(deps, inviteCode, b);
    await forfeitGame(deps, gameId, b);
    expect(await getPlayerStats(deps.db, a)).toMatchObject({ played: 1, won: 1, lost: 0 });
    expect(await getPlayerStats(deps.db, b)).toMatchObject({ played: 1, won: 0, lost: 1, mostWonAgainst: [] });
  });

  it('ordnet die Gegner nach Siegen bzw. Niederlagen', async () => {
    const me = await makeAccount(deps.db);
    const often = await makeAccount(deps.db);
    const once = await makeAccount(deps.db);
    const strong = await makeAccount(deps.db);
    await playFriendGame(deps, me, often, [true, false]);
    await playFriendGame(deps, me, often, [true, false]);
    await playFriendGame(deps, me, once, [true, false]);
    await playFriendGame(deps, me, strong, [false, true]);
    await playFriendGame(deps, me, strong, [false, true]);
    await playFriendGame(deps, me, strong, [false, true]);
    await playFriendGame(deps, me, once, [false, true]);

    const s = await getPlayerStats(deps.db, me);
    expect(s).toMatchObject({ played: 7, won: 3, lost: 4, drawn: 0 });
    expect(s.mostWonAgainst.map((o) => [o.accountId, o.won])).toEqual([[often, 2], [once, 1]]);
    expect(s.mostLostAgainst.map((o) => [o.accountId, o.lost])).toEqual([[strong, 3], [once, 1]]);
  });

  it('zählt Partien gegen gelöschte Gegner mit, nennt diese aber nicht', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const c = await makeAccount(deps.db);
    await playFriendGame(deps, a, b, [true, false]);
    await playFriendGame(deps, a, c, [true, false]);
    await deps.db.query('UPDATE accounts SET deleted_at = $2 WHERE id = $1', [b, env.clock.now]);
    await playFriendGame(deps, a, c, [false, true]);
    await deps.db.query('DELETE FROM accounts WHERE id = $1', [c]); // Spalte in games wird NULL

    const s = await getPlayerStats(deps.db, a);
    expect(s).toMatchObject({ played: 3, won: 2, lost: 1, mostWonAgainst: [], mostLostAgainst: [] });
  });
});

describe('Reihenfolge der Gegnerlisten', () => {
  const opp = (accountId: string, won: number, lost: number, drawn = 0): OpponentTally => ({
    accountId, nickname: accountId, avatar: null, isGuest: false, played: won + lost + drawn, won, lost, drawn,
  });

  it('nimmt bei gleich vielen Siegen erst die deutlichere Bilanz, dann mehr Partien, dann die Konto-ID', () => {
    const { mostWonAgainst, mostLostAgainst } = rankOpponents([
      opp('d', 2, 0, 1), opp('c', 2, 0), opp('b', 2, 1), opp('a', 2, 0), opp('e', 0, 3),
    ]);
    expect(mostWonAgainst.map((o) => o.accountId)).toEqual(['d', 'a', 'c', 'b']);
    expect(mostLostAgainst.map((o) => o.accountId)).toEqual(['e', 'b']);
  });

  it('nennt höchstens die ersten Gegner jeder Liste', () => {
    const many = Array.from({ length: OPPONENT_LIST_LIMIT + 3 }, (_, i) => opp(`p${i}`, i + 1, i + 1));
    const { mostWonAgainst, mostLostAgainst } = rankOpponents(many);
    expect(mostWonAgainst).toHaveLength(OPPONENT_LIST_LIMIT);
    expect(mostWonAgainst[0]!.accountId).toBe(`p${OPPONENT_LIST_LIMIT + 2}`);
    expect(mostLostAgainst).toHaveLength(OPPONENT_LIST_LIMIT);
  });
});
