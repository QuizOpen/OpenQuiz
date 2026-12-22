import { beforeEach, describe, expect, it } from 'vitest';
import { declineRematch, startRematch, createFriendGame, forfeitGame, joinFriendGame, type GameDeps } from '../src/games';
import { GAME_CONFIG } from '@openquiz/core';
import {
  extremeChoices, getPlayerStats, OPPONENT_LIST_LIMIT, rankCategories, rankOpponents, type CategoryAccuracy, type CategoryChoice, type OpponentTally,
} from '../src/progression';
import { createTestEnv, makeAccount, playFriendGame, playOut, seedQuestions, type TestEnv } from './helpers';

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
    expect(await getPlayerStats(deps.db, a, '2026-01-01')).toEqual({
      played: 0, won: 0, lost: 0, drawn: 0, answers: 0, correct: 0, accuracy: null, categories: [], mastery: [],
      mostChosen: null, leastChosen: null, mostWonAgainst: [], mostLostAgainst: [],
    });
  });

  it('zählt Siege, Niederlagen und Unentschieden aus beiden Plätzen der Partie', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await playFriendGame(deps, a, b, [true, false]); // a gewinnt als Platz 0
    await playFriendGame(deps, b, a, [true, false]); // a verliert als Platz 1
    await playFriendGame(deps, b, a, [false, true]); // a gewinnt als Platz 1
    await playFriendGame(deps, a, b, [true, true]); // Unentschieden

    const s = await getPlayerStats(deps.db, a, '2026-01-01');
    expect(s).toMatchObject({ played: 4, won: 2, lost: 1, drawn: 1 });
    const vsB = { accountId: b, nickname: await nickname(b), played: 4, won: 2, lost: 1, drawn: 1 };
    expect(s.mostWonAgainst).toEqual([expect.objectContaining(vsB)]);
    expect(s.mostLostAgainst).toEqual([expect.objectContaining(vsB)]);
    expect(await getPlayerStats(deps.db, b, '2026-01-01')).toMatchObject({ played: 4, won: 1, lost: 2, drawn: 1 });
  });

  it('wertet eine Aufgabe als Niederlage des Aufgebenden', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(deps, a);
    const { gameId } = await joinFriendGame(deps, inviteCode, b);
    await forfeitGame(deps, gameId, b);
    expect(await getPlayerStats(deps.db, a, '2026-01-01')).toMatchObject({ played: 1, won: 1, lost: 0 });
    expect(await getPlayerStats(deps.db, b, '2026-01-01')).toMatchObject({ played: 1, won: 0, lost: 1, mostWonAgainst: [] });
  });

  // Sieben ganze Partien: gegen echtes PostgreSQL dauert das um die 6 s.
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

    const s = await getPlayerStats(deps.db, me, '2026-01-01');
    expect(s).toMatchObject({ played: 7, won: 3, lost: 4, drawn: 0 });
    expect(s.mostWonAgainst.map((o) => [o.accountId, o.won])).toEqual([[often, 2], [once, 1]]);
    expect(s.mostLostAgainst.map((o) => [o.accountId, o.lost])).toEqual([[strong, 3], [once, 1]]);
  }, 20_000);

  it('zählt Partien gegen gelöschte Gegner mit, nennt diese aber nicht', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const c = await makeAccount(deps.db);
    await playFriendGame(deps, a, b, [true, false]);
    await playFriendGame(deps, a, c, [true, false]);
    await deps.db.query('UPDATE accounts SET deleted_at = $2 WHERE id = $1', [b, env.clock.now]);
    await playFriendGame(deps, a, c, [false, true]);
    await deps.db.query('DELETE FROM accounts WHERE id = $1', [c]); // Spalte in games wird NULL

    const s = await getPlayerStats(deps.db, a, '2026-01-01');
    expect(s).toMatchObject({ played: 3, won: 2, lost: 1, mostWonAgainst: [], mostLostAgainst: [] });
  });
});

describe('Trefferquote und Kategorien', () => {
  const perPlayer = GAME_CONFIG.rounds * GAME_CONFIG.questionsPerRound;

  it('zählt jede gegebene Antwort und gruppiert sie nach Kategorie, beste Quote zuerst', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await playFriendGame(deps, a, b, [true, false]);
    const sa = await getPlayerStats(deps.db, a, '2026-01-01');
    expect(sa).toMatchObject({ answers: perPlayer, correct: perPlayer, accuracy: 1 });
    expect(sa.categories.reduce((n, c) => n + c.answers, 0)).toBe(perPlayer);
    const sb = await getPlayerStats(deps.db, b, '2026-01-01');
    expect(sb).toMatchObject({ answers: perPlayer, correct: 0, accuracy: 0 });
    expect(sb.categories.every((c) => c.rate === 0 && c.name.length > 0)).toBe(true);
  });

  it('nennt die gewählten Kategorien nur für den, der gewählt hat', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await playFriendGame(deps, a, b, [true, false]); // a wählt die Runden 0, 2, …, b die Runden 1, 3, …
    const sa = await getPlayerStats(deps.db, a, '2026-01-01');
    expect(sa.mostChosen).toMatchObject({ picks: expect.any(Number), offered: expect.any(Number) });
    expect(sa.mostChosen!.picks).toBeGreaterThanOrEqual(1);
    expect(sa.mostChosen!.picks).toBeLessThanOrEqual(Math.ceil(GAME_CONFIG.rounds / 2));
  });

  it('lässt eine abgelehnte Revanche aus Partien, Trefferquote und Kategorien heraus', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const old = await playFriendGame(deps, a, b, [true, false]);
    const before = await getPlayerStats(deps.db, a, '2026-01-01');
    const { gameId } = await startRematch(deps, old, a);
    await playOut(deps, gameId, [a, b], [true, true], 4); // a wählt und beantwortet seine Fragen
    const during = await getPlayerStats(deps.db, a, '2026-01-01');
    expect(during.answers).toBeGreaterThan(before.answers); // läuft noch: Antworten zählen
    await declineRematch(deps, gameId, b);
    expect(await getPlayerStats(deps.db, a, '2026-01-01')).toEqual(before);
    expect(await getPlayerStats(deps.db, b, '2026-01-01')).toMatchObject({ played: 1, answers: perPlayer, correct: 0 });
  });
});

describe('Reihenfolge der Kategorien', () => {
  const cat = (categoryId: string, correct: number, answers: number, name = categoryId): CategoryAccuracy => ({
    categoryId, name, answers, correct, rate: correct / answers,
  });

  it('sortiert nach Trefferquote, dann mehr Antworten, Name und ID', () => {
    const ranked = rankCategories([cat('c', 1, 2), cat('b', 3, 6), cat('a', 1, 1), cat('d', 0, 4), cat('e', 3, 6, 'AAA')]);
    expect(ranked.map((c) => c.categoryId)).toEqual(['a', 'e', 'b', 'c', 'd']);
  });
});

describe('Häufigste und seltenste Kategorie', () => {
  const choice = (categoryId: string, picks: number, offered: number): CategoryChoice => ({ categoryId, name: categoryId, picks, offered });

  it('hat ohne Wahl weder noch', () => {
    expect(extremeChoices([])).toEqual({ mostChosen: null, leastChosen: null });
    expect(extremeChoices([choice('a', 0, 3)])).toEqual({ mostChosen: null, leastChosen: null });
  });

  it('nennt als seltenste auch eine angebotene, nie gewählte Kategorie', () => {
    const r = extremeChoices([choice('a', 5, 8), choice('b', 2, 8), choice('c', 0, 4)]);
    expect(r.mostChosen?.categoryId).toBe('a');
    expect(r.leastChosen?.categoryId).toBe('c');
  });

  it('entscheidet Gleichstände nach Angebot und dann nach Name', () => {
    const r = extremeChoices([choice('a', 3, 9), choice('b', 3, 4), choice('c', 1, 2), choice('d', 1, 6)]);
    expect(r.mostChosen?.categoryId).toBe('b'); // gleich oft gewählt, aber seltener angeboten
    expect(r.leastChosen?.categoryId).toBe('d'); // gleich selten gewählt, aber öfter angeboten
  });

  it('hat bei nur einer Kategorie keine seltenste', () => {
    expect(extremeChoices([choice('a', 2, 2)])).toMatchObject({ mostChosen: { categoryId: 'a' }, leastChosen: null });
  });
});

describe('Reihenfolge der Gegnerlisten', () => {
  const opp = (accountId: string, won: number, lost: number, drawn = 0): OpponentTally => ({
    accountId, nickname: accountId, avatar: null, flame: 0, isGuest: false, played: won + lost + drawn, won, lost, drawn,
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
