import { beforeEach, describe, expect, it } from 'vitest';
import { currentActor, GAME_CONFIG, type GameState } from '@openquiz/core';
import {
  chooseCategory,
  createFriendGame,
  eloWindow,
  findRandomOpponent,
  startQuestion,
  getGame,
  joinFriendGame,
  leaveQueue,
  matchWaiting,
  pollMatch,
  purgeStaleQueue,
  submitAnswer,
  type GameDeps,
  type NotificationEvent,
} from '../src/games';
import { createTestEnv, makeAccount, playOut as playOutSteps, seedQuestions, shownIndex, type TestEnv } from './helpers';

let env: TestEnv;
let deps: GameDeps;
let events: NotificationEvent[];

beforeEach(async () => {
  env = await createTestEnv();
  events = [];
  deps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng, notifier: { notify: async (e) => void events.push(e) } };
  await seedQuestions(deps.db);
});

const SECOND = 1000;

async function readState(gameId: string): Promise<GameState> {
  return (await deps.db.query('SELECT state FROM games WHERE id = $1', [gameId])).rows[0]!.state;
}

/** Spielt die Partie durch; die Spieler in `winners` antworten richtig, der Rest falsch. */
async function playOut(gameId: string, ids: [string, string], correct: [boolean, boolean]): Promise<void> {
  for (let guard = 0; guard < 100; guard++) {
    const state = await readState(gameId);
    if (state.status !== 'active') return;
    const actor = currentActor(state)!;
    const account = ids[actor.slot];
    if (actor.action === 'choose_category') {
      await chooseCategory(deps, gameId, account, state.rounds[actor.roundIndex]!.categoryChoices[0]!);
    } else {
      await startQuestion(deps, gameId, account);
      const q = state.rounds[actor.roundIndex]!.questions[actor.questionIndex]!;
      await submitAnswer(deps, gameId, account, await shownIndex(deps.db, gameId, actor.slot, actor.roundIndex, actor.questionIndex, correct[actor.slot] ? q.correctIndex : (q.correctIndex + 1) % 4));
    }
  }
  throw new Error('Partie endet nicht');
}

const elo = async (id: string) => (await deps.db.query('SELECT elo FROM accounts WHERE id = $1', [id])).rows[0]!.elo as number;

describe('Elo-Fenster', () => {
  it('wächst alle 30 Sekunden um 100', () => {
    expect(eloWindow(0)).toBe(100);
    expect(eloWindow(29 * SECOND)).toBe(100);
    expect(eloWindow(30 * SECOND)).toBe(200);
    expect(eloWindow(120 * SECOND)).toBe(500);
  });
});

describe('Zufallsgegner', () => {
  it('stellt den ersten Spieler in die Schlange und paart ihn mit dem zweiten', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    expect(await findRandomOpponent(deps, a)).toEqual({ matched: false });
    expect(await pollMatch(deps, a)).toMatchObject({ matched: false, waiting: true });

    const second = await findRandomOpponent(deps, b);
    expect(second.matched).toBe(true);
    const gameId = (second as { gameId: string }).gameId;

    // Wer gerade sucht, ist da und beginnt. Der Wartende bekommt die Partie beim Abfragen und erfährt
    // mit „Du bist dran“ davon, sobald er spielen kann.
    const detail = await getGame(deps, gameId, b);
    expect(detail).toMatchObject({ status: 'active', mode: 'random' });
    expect(detail.view?.turn).toMatchObject({ slot: detail.view?.mySlot, action: 'choose_category' });
    expect(events).toEqual([]);

    expect(await pollMatch(deps, a)).toEqual({ matched: true, gameId, waiting: false });
    // Danach ist die Schlange leer.
    expect(await pollMatch(deps, a)).toMatchObject({ matched: false, waiting: false });
  });

  it('paart zwei Wartende nachträglich, sobald das Fenster reicht; der später Gekommene beginnt', async () => {
    const strong = await makeAccount(deps.db, { elo: 1150 });
    const weak = await makeAccount(deps.db, { elo: 1000 });
    await findRandomOpponent(deps, strong);
    env.clock.advance(1 * SECOND);
    expect((await findRandomOpponent(deps, weak)).matched).toBe(false);
    expect(await matchWaiting(deps)).toBe(0); // Fenster 100 < 150

    env.clock.advance(29 * SECOND); // der länger Wartende ist bei 200
    expect(await matchWaiting(deps)).toBe(1);

    const match = await pollMatch(deps, weak);
    expect(match).toMatchObject({ matched: true });
    const gameId = (match as { gameId: string }).gameId;
    expect(await pollMatch(deps, strong)).toMatchObject({ matched: true, gameId });
    const detail = await getGame(deps, gameId, weak);
    expect(detail.view?.turn).toMatchObject({ slot: detail.view?.mySlot, action: 'choose_category' });
    expect(events).toEqual([{ accountId: weak, gameId, kind: 'game_started' }]);
    expect(await matchWaiting(deps)).toBe(0);
  });

  it('paart auch nachträglich keine blockierten Spieler', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await deps.db.query('INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)', [a, b]);
    await findRandomOpponent(deps, a);
    await findRandomOpponent(deps, b);
    env.clock.advance(120 * SECOND);
    expect(await matchWaiting(deps)).toBe(0);
  });

  it('reiht nicht doppelt ein', async () => {
    const a = await makeAccount(deps.db);
    await findRandomOpponent(deps, a);
    await findRandomOpponent(deps, a);
    const { rows } = await deps.db.query('SELECT count(*)::int AS n FROM matchmaking_queue');
    expect(rows[0]!.n).toBe(1);
  });

  it('paart Spieler mit sehr unterschiedlicher Wertung erst nach genug Wartezeit', async () => {
    const strong = await makeAccount(deps.db, { elo: 1500 });
    const weak = await makeAccount(deps.db, { elo: 1000 });
    await findRandomOpponent(deps, strong);
    expect((await findRandomOpponent(deps, weak)).matched).toBe(false);
    await leaveQueue(deps, weak);

    env.clock.advance(119 * SECOND); // Fenster 100 + 3*100 = 400 < 500
    expect((await findRandomOpponent(deps, weak)).matched).toBe(false);
    await leaveQueue(deps, weak);

    env.clock.advance(1 * SECOND); // Fenster 500
    expect((await findRandomOpponent(deps, weak)).matched).toBe(true);
  });

  it('wählt den Wartenden mit der nächsten Wertung', async () => {
    // far und near liegen weit genug auseinander, um sich nicht gegenseitig zu paaren.
    const far = await makeAccount(deps.db, { elo: 905 });
    const near = await makeAccount(deps.db, { elo: 1030 });
    const me = await makeAccount(deps.db, { elo: 1000 });
    await findRandomOpponent(deps, far);
    await findRandomOpponent(deps, near);
    const res = await findRandomOpponent(deps, me);
    expect(res.matched).toBe(true);
    const game = await getGame(deps, (res as { gameId: string }).gameId, me);
    expect(game.opponent?.id).toBe(near);
  });

  it('überspringt blockierte Spieler und laufende Partien gegeneinander', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await deps.db.query('INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)', [a, b]);
    await findRandomOpponent(deps, a);
    expect((await findRandomOpponent(deps, b)).matched).toBe(false);
    await leaveQueue(deps, a);
    await leaveQueue(deps, b);

    const c = await makeAccount(deps.db);
    const d = await makeAccount(deps.db);
    await findRandomOpponent(deps, c);
    const first = await findRandomOpponent(deps, d);
    expect(first.matched).toBe(true);
    await pollMatch(deps, c);
    // c und d spielen schon gegeneinander: ein zweites Match zwischen ihnen gibt es nicht.
    await findRandomOpponent(deps, c);
    expect((await findRandomOpponent(deps, d)).matched).toBe(false);
  });

  it('paart trotz laufender Freundespartie, aber nur zu einer Zufallspartie je Gegner', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(deps, a);
    await joinFriendGame(deps, inviteCode, b);

    await findRandomOpponent(deps, a);
    expect((await findRandomOpponent(deps, b)).matched).toBe(true);
    await pollMatch(deps, a);

    await findRandomOpponent(deps, a);
    expect((await findRandomOpponent(deps, b)).matched).toBe(false);
  });

  it('beachtet das Partien-Limit für Gäste', async () => {
    const guest = await makeAccount(deps.db, { guest: true });
    for (let i = 0; i < GAME_CONFIG.maxActiveGamesGuest; i++) {
      const other = await makeAccount(deps.db);
      await findRandomOpponent(deps, other);
      expect((await findRandomOpponent(deps, guest)).matched).toBe(true);
    }
    await expect(findRandomOpponent(deps, guest)).rejects.toMatchObject({ code: 'limit_reached' });
  });

  it('lässt Spieler die Schlange verlassen und sucht höchstens 24 Stunden', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await findRandomOpponent(deps, a);
    await leaveQueue(deps, a);
    expect(await pollMatch(deps, a)).toMatchObject({ waiting: false });

    await findRandomOpponent(deps, b);
    // Nach einer halben Stunde wird noch gesucht.
    env.clock.advance(30 * 60 * SECOND);
    expect(await purgeStaleQueue(deps)).toBe(0);
    expect(await pollMatch(deps, b)).toMatchObject({ waiting: true });
    env.clock.advance(24 * 3600 * SECOND);
    expect(await purgeStaleQueue(deps)).toBe(1);
  });

  it('merkt eine gefundene Partie zehn Minuten lang für den Wartenden', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await findRandomOpponent(deps, a);
    env.clock.advance(3600 * SECOND);
    await findRandomOpponent(deps, b);
    // Gezählt wird ab der Paarung, nicht ab Suchbeginn.
    env.clock.advance(9 * 60 * SECOND);
    expect(await purgeStaleQueue(deps)).toBe(0);
    env.clock.advance(2 * 60 * SECOND);
    expect(await purgeStaleQueue(deps)).toBe(1);
    expect(await pollMatch(deps, a)).toMatchObject({ matched: false, waiting: false });
  });
});

describe('Elo nach Partien', () => {
  async function matchedGame(eloA = 1000, eloB = 1000) {
    const a = await makeAccount(deps.db, { elo: eloA });
    const b = await makeAccount(deps.db, { elo: eloB });
    // b wartet, a sucht und beginnt damit (Spieler 0).
    await findRandomOpponent(deps, b);
    const res = (await findRandomOpponent(deps, a)) as { gameId: string };
    return { a, b, gameId: res.gameId };
  }

  it('verteilt Elo nach dem Sieg und zeigt die Änderung in der Partie', async () => {
    const { a, b, gameId } = await matchedGame();
    await playOut(gameId, [a, b], [true, false]);
    expect(await elo(a)).toBe(1016);
    expect(await elo(b)).toBe(984);
    expect((await getGame(deps, gameId, a)).eloChange).toBe(16);
    expect((await getGame(deps, gameId, b)).eloChange).toBe(-16);
  });

  it('lässt Elo bei einem Remis zwischen Gleichstarken unverändert', async () => {
    const { a, b, gameId } = await matchedGame();
    await playOut(gameId, [a, b], [true, true]);
    expect(await elo(a)).toBe(1000);
    expect(await elo(b)).toBe(1000);
    expect((await getGame(deps, gameId, a)).eloChange).toBe(0);
  });

  it('wertet auch eine verfallene Partie', async () => {
    const { a, b, gameId } = await matchedGame();
    const { processInactivity } = await import('../src/games');
    // Runde 1 beide, Runde 2 beginnt b: Danach ist wieder a am Zug.
    await playOutSteps(deps, gameId, [a, b], [true, true], 11);
    env.clock.advance(73 * 3_600_000);
    await processInactivity(deps);
    // a war am Zug und hat nicht gespielt: b gewinnt.
    expect(await elo(b)).toBe(1016);
    expect(await elo(a)).toBe(984);
    expect((await getGame(deps, gameId, b)).status).toBe('forfeited');
  });

  it('lässt Elo unberührt, wenn die Partie vor der ersten gemeinsamen Runde verfällt', async () => {
    const { a, b, gameId } = await matchedGame();
    const { processInactivity } = await import('../src/games');
    env.clock.advance(73 * 3_600_000);
    await processInactivity(deps);
    expect(await elo(a)).toBe(1000);
    expect(await elo(b)).toBe(1000);
    expect(await getGame(deps, gameId, b)).toMatchObject({ status: 'cancelled', eloChange: null });
  });

  it('verändert Elo auch bei Freundespartien und zeigt die Änderung', async () => {
    const { createFriendGame, joinFriendGame } = await import('../src/games');
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(deps, b);
    const { gameId } = await joinFriendGame(deps, inviteCode, a);
    await playOut(gameId, [a, b], [true, false]);
    expect(await elo(a)).toBe(1016);
    expect(await elo(b)).toBe(984);
    expect((await getGame(deps, gameId, a)).eloChange).toBe(16);
  });
});

describe('Gegnersuche nach Sprache', () => {
  it('paart nur Spieler derselben Sprache', async () => {
    await seedQuestions(deps.db, 8, ['geografie', 'sport', 'musik'], 'en');
    const de = await makeAccount(deps.db);
    const en1 = await makeAccount(deps.db);
    const en2 = await makeAccount(deps.db);

    expect(await findRandomOpponent(deps, de, 'de')).toEqual({ matched: false });
    expect(await findRandomOpponent(deps, en1, 'en')).toEqual({ matched: false });
    const m = await findRandomOpponent(deps, en2, 'en');
    expect(m.matched).toBe(true);
    const gameId = (m as { gameId: string }).gameId;
    expect((await pollMatch(deps, en1)).matched).toBe(true);
    expect(await pollMatch(deps, de)).toEqual({ matched: false, waiting: true });

    const { rows } = await deps.db.query('SELECT language, player0_id, player1_id FROM games WHERE id = $1', [gameId]);
    expect(rows[0]).toMatchObject({ language: 'en', player0_id: en2, player1_id: en1 });
  });
});
