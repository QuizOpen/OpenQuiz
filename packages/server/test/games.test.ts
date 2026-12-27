import { beforeEach, describe, expect, it } from 'vitest';
import { currentActor, GAME_CONFIG, type GameState } from '@openquiz/core';
import {
  GameError,
  addFriend,
  blockAccount,
  cancelWaitingGame,
  challengeFriend,
  listFriends,
  removeFriend,
  chooseCategory,
  createFriendGame,
  declineRematch,
  findRandomOpponent,
  forfeitGame,
  startQuestion,
  getGame,
  getInvite,
  getInviteLink,
  getRoundReview,
  joinFriendGame,
  listGames,
  processInactivity,
  remindIdlePlayers,
  startRematch,
  submitAnswer,
  type GameDeps,
  type NotificationEvent,
  answerDisplayOrder,
} from '../src/games';
import { getPlayerStats } from '../src/progression';
import { createTestEnv, makeAccount, playFriendGame, playOut, seedQuestions, shownIndex, type TestEnv, makeUser } from './helpers';
import { answerOrder } from '@openquiz/core';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

let env: TestEnv;
let deps: GameDeps;
let events: NotificationEvent[];

beforeEach(async () => {
  env = await createTestEnv();
  events = [];
  gameCounter = 0;
  deps = {
    db: env.deps.db,
    now: env.deps.now,
    rng: env.deps.rng,
    notifier: { notify: async (e) => void events.push(e) },
  };
  await seedQuestions(deps.db);
});

const expectGameError = async (promise: Promise<unknown>, code: string) => {
  await expect(promise).rejects.toMatchObject({ name: 'GameError', code });
};

let gameCounter = 0;
async function startedGame(): Promise<{ gameId: string; a: string; b: string }> {
  const n = ++gameCounter;
  const a = await makeAccount(deps.db, { nickname: n === 1 ? 'Alice' : `Alice${n}` });
  const b = await makeAccount(deps.db, { nickname: n === 1 ? 'Bob' : `Bob${n}` });
  // b lädt ein, a nimmt an und beginnt (Spieler 0).
  const { inviteCode } = await createFriendGame(deps, b);
  const { gameId } = await joinFriendGame(deps, inviteCode, a);
  return { gameId, a, b };
}

async function readState(gameId: string): Promise<GameState> {
  const { rows } = await deps.db.query('SELECT state FROM games WHERE id = $1', [gameId]);
  return rows[0]!.state;
}

/** Spielt einen Zug des aktuellen Spielers; `correct` steuert, ob richtig geantwortet wird. */
async function playTurn(gameId: string, ids: [string, string], correct: boolean): Promise<void> {
  const state = await readState(gameId);
  const actor = currentActor(state)!;
  const account = ids[actor.slot];
  if (actor.action === 'choose_category') {
    await chooseCategory(deps, gameId, account, state.rounds[actor.roundIndex]!.categoryChoices[0]!);
    return;
  }
  await startQuestion(deps, gameId, account);
  const q = state.rounds[actor.roundIndex]!.questions[actor.questionIndex]!;
  await submitAnswer(deps, gameId, account, await shownIndex(deps.db, gameId, actor.slot, actor.roundIndex, actor.questionIndex, correct ? q.correctIndex : (q.correctIndex + 1) % 4));
}

describe('Mischung der Antworten', () => {
  it('hängt am Geheimnis der Partie, Partien ohne behalten ihre Reihenfolge', async () => {
    const orders = (salt: string | null) =>
      Array.from({ length: 12 }, (_, i) => answerDisplayOrder({ id: 'partie', shuffle_salt: salt }, 0, 0, i).join('')).join();
    expect(orders('a')).not.toBe(orders('b'));
    expect(orders(null)).toBe(Array.from({ length: 12 }, (_, i) => answerOrder(`partie:0:0:${i}`).join('')).join());
    const { gameId } = await createFriendGame(deps, await makeAccount(deps.db));
    const { rows } = await deps.db.query('SELECT shuffle_salt FROM games WHERE id = $1', [gameId]);
    expect(rows[0]!.shuffle_salt).toBeTruthy();
  });
});

describe('Persönlicher Einladungslink', () => {
  it('bleibt für jeden Spieler derselbe und läuft nie ab', async () => {
    const a = await makeAccount(deps.db, { nickname: 'Alice' });
    const { inviteCode } = await getInviteLink(deps, a);
    expect(inviteCode.length).toBeGreaterThanOrEqual(12);
    expect((await getInviteLink(deps, a)).inviteCode).toBe(inviteCode);
    env.clock.advance(400 * DAY);
    await processInactivity(deps);
    const invite = await getInvite(deps, inviteCode);
    expect(invite).toMatchObject({ gameId: null, expired: false, creator: { nickname: 'Alice' } });
  });

  it('startet bei jedem Beitritt eine neue Partie gegen den Besitzer, der Beitretende ist zuerst dran', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const c = await makeAccount(deps.db);
    const { inviteCode } = await getInviteLink(deps, a);
    const first = await joinFriendGame(deps, inviteCode, b);
    const second = await joinFriendGame(deps, inviteCode, c);
    expect(first.gameId).not.toBe(second.gameId);
    for (const [joiner, { gameId }] of [[b, first], [c, second]] as const) {
      const detail = await getGame(deps, gameId, joiner);
      expect(detail).toMatchObject({ status: 'active', mode: 'friend', inviteCode: null });
      expect(detail.view?.turn).toMatchObject({ slot: detail.view?.mySlot, action: 'choose_category' });
    }
    // Der Besitzer hört davon erst, wenn er dran ist.
    expect(events).toEqual([]);
    // Kategorie wählen und drei Fragen beantworten.
    for (let i = 0; i < 4; i++) await playTurn(first.gameId, [b, a], true);
    expect(events).toEqual([{ accountId: a, gameId: first.gameId, kind: 'your_turn' }]);
  });

  it('führt in die laufende Partie, statt eine zweite gegen denselben Spieler anzulegen', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await getInviteLink(deps, a);
    const { gameId } = await joinFriendGame(deps, inviteCode, b);
    expect((await joinFriendGame(deps, inviteCode, b)).gameId).toBe(gameId);

    await forfeitGame(deps, gameId, b);
    const next = await joinFriendGame(deps, inviteCode, b);
    expect(next.gameId).not.toBe(gameId);
  });

  it('verbietet den eigenen Link und respektiert Blockierungen', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await getInviteLink(deps, a);
    await expectGameError(joinFriendGame(deps, inviteCode, a), 'self_join');
    await deps.db.query('INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)', [a, b]);
    await expectGameError(joinFriendGame(deps, inviteCode, b), 'blocked');
  });

  it('achtet auf das Partie-Limit des Beitretenden und des Besitzers', async () => {
    const host = await makeAccount(deps.db, { guest: true, nickname: 'Hosty' });
    const { inviteCode } = await getInviteLink(deps, host);
    for (let i = 0; i < GAME_CONFIG.maxActiveGamesGuest; i++) await createFriendGame(deps, host);
    const b = await makeAccount(deps.db);
    await expect(joinFriendGame(deps, inviteCode, b)).rejects.toMatchObject({ code: 'limit_reached', params: { name: 'Hosty' } });

    const guest = await makeAccount(deps.db, { guest: true });
    for (let i = 0; i < GAME_CONFIG.maxActiveGamesGuest; i++) await createFriendGame(deps, guest);
    const other = await makeAccount(deps.db);
    const link = await getInviteLink(deps, other);
    await expectGameError(joinFriendGame(deps, link.inviteCode, guest), 'limit_reached');
  });

  it('lässt Admins beliebig viele Partien laufen, auch wenn andere beitreten', async () => {
    const admin = await makeUser(deps.db, 'admin');
    for (let i = 0; i < 31; i++) await createFriendGame(deps, admin);
    const { inviteCode } = await getInviteLink(deps, admin);
    await expect(joinFriendGame(deps, inviteCode, await makeAccount(deps.db))).resolves.toBeTruthy();

    // Wer kein Admin ist, behält das Limit.
    const player = await makeAccount(deps.db);
    for (let i = 0; i < 30; i++) await createFriendGame(deps, player);
    await expectGameError(createFriendGame(deps, player), 'limit_reached');
  });

  it('nennt alle offenen Partien und höchstens 100 beendete', async () => {
    const admin = await makeUser(deps.db, 'admin');
    for (const status of ['waiting', 'cancelled']) {
      await deps.db.query(
        `INSERT INTO games (mode, status, player0_id, language, last_activity_at, created_at)
         SELECT 'friend', $2, $1, 'de', $3, $3 FROM generate_series(1, 101)`,
        [admin, status, env.clock.now],
      );
    }
    const games = await listGames(deps, admin);
    expect(games.filter((g) => g.status === 'waiting')).toHaveLength(101);
    expect(games.filter((g) => g.status === 'cancelled')).toHaveLength(100);
  });

  it('spielt in der Sprache, die der Besitzer zuletzt hatte', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await getInviteLink(deps, a, 'de');
    await getInviteLink(deps, a, 'en');
    expect((await getInvite(deps, inviteCode)).language).toBe('en');
    await seedQuestions(deps.db, 20, ['geografie', 'sport', 'musik', 'film'], 'en');
    const { gameId } = await joinFriendGame(deps, inviteCode, b);
    const { rows } = await deps.db.query<{ language: string }>('SELECT language FROM games WHERE id = $1', [gameId]);
    expect(rows[0]!.language).toBe('en');
  });

  it('gilt nicht mehr, wenn das Konto des Besitzers gelöscht ist', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await getInviteLink(deps, a);
    await deps.db.query('UPDATE accounts SET deleted_at = $2 WHERE id = $1', [a, env.clock.now]);
    await expectGameError(getInvite(deps, inviteCode), 'not_found');
    await expectGameError(joinFriendGame(deps, inviteCode, b), 'not_found');
  });
});

describe('Revanche', () => {
  it('startet sofort eine neue Partie gegen denselben Gegner, wer sie fordert, ist zuerst dran', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db, { nickname: 'Bob' });
    const old = await playFriendGame(deps, a, b, [true, false]);
    events.length = 0;
    const { gameId } = await startRematch(deps, old, b);
    expect(gameId).not.toBe(old);
    const detail = await getGame(deps, gameId, b);
    expect(detail).toMatchObject({ status: 'active', mode: 'friend', inviteCode: null });
    expect(detail.view?.turn).toMatchObject({ slot: detail.view?.mySlot, action: 'choose_category' });
    expect((await getGame(deps, gameId, a)).opponent?.nickname).toBe('Bob');
    // Der Gegner hört davon erst, wenn er dran ist.
    expect(events).toEqual([]);
  });

  it('nach einer Zufallspartie ist sie eine Freundespartie, die der Eingeladene ablehnen kann', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await findRandomOpponent(deps, a);
    const match = await findRandomOpponent(deps, b);
    const old = (match as { gameId: string }).gameId;
    await forfeitGame(deps, old, b);
    expect(await getGame(deps, old, a)).toMatchObject({ mode: 'random', status: 'forfeited' });

    const { gameId } = await startRematch(deps, old, a);
    expect(await getGame(deps, gameId, b)).toMatchObject({ mode: 'friend', status: 'active', rematch: true, canDeclineRematch: true });
  });

  it('führt in die laufende Partie, wenn beide gleichzeitig Revanche fordern', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const old = await playFriendGame(deps, a, b, [true, false]);
    const first = await startRematch(deps, old, a);
    expect((await startRematch(deps, old, b)).gameId).toBe(first.gameId);
  });

  it('gibt es nur nach einer beendeten Partie, nur für Beteiligte und nicht bei Blockierung', async () => {
    const { gameId, a, b } = await startedGame();
    await expectGameError(startRematch(deps, gameId, a), 'invalid_state');
    const stranger = await makeAccount(deps.db);
    await forfeitGame(deps, gameId, b);
    await expectGameError(startRematch(deps, gameId, stranger), 'forbidden');
    await deps.db.query('INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)', [b, a]);
    await expectGameError(startRematch(deps, gameId, a), 'blocked');
  });

  it('achtet auf das Partie-Limit des Gegners', async () => {
    const a = await makeAccount(deps.db);
    const guest = await makeAccount(deps.db, { guest: true, nickname: 'Gasti' });
    const old = await playFriendGame(deps, a, guest, [true, false]);
    for (let i = 0; i < GAME_CONFIG.maxActiveGamesGuest; i++) await createFriendGame(deps, guest);
    await expect(startRematch(deps, old, a)).rejects.toMatchObject({ code: 'limit_reached', params: { name: 'Gasti' } });
  });

  it('scheitert, wenn das Konto des Gegners gelöscht ist', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const old = await playFriendGame(deps, a, b, [true, false]);
    await deps.db.query('UPDATE accounts SET deleted_at = $2 WHERE id = $1', [b, env.clock.now]);
    await expectGameError(startRematch(deps, old, a), 'not_found');
  });
});

describe('Revanche in der Partienliste', () => {
  const rematched = async (accountId: string, gameId: string) => (await listGames(deps, accountId)).find((g) => g.id === gameId)?.rematched;

  it('markiert nur die Ausgangspartie, bei beiden Spielern', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const older = await playFriendGame(deps, a, b, [true, false]);
    const old = await playFriendGame(deps, a, b, [true, false]);
    expect(await rematched(a, old)).toBe(false);
    const { gameId } = await startRematch(deps, old, a);
    expect(await rematched(a, old)).toBe(true);
    expect(await rematched(b, old)).toBe(true);
    expect(await rematched(a, older)).toBe(false);
    expect(await rematched(a, gameId)).toBe(false);
  });

  it('nimmt die Markierung zurück, wenn die Revanche abgelehnt wird', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const old = await playFriendGame(deps, a, b, [true, false]);
    const { gameId } = await startRematch(deps, old, a);
    await declineRematch(deps, gameId, b);
    expect(await rematched(a, old)).toBe(false);
  });
});

describe('Revanche ablehnen', () => {
  async function openRematch() {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const old = await playFriendGame(deps, a, b, [true, false]);
    const { gameId } = await startRematch(deps, old, a); // a lädt ein, b ist eingeladen
    return { a, b, gameId };
  }

  it('bricht die Partie ab; sie fällt aus der Liste der laufenden Partien und aus dem Limit', async () => {
    const { a, b, gameId } = await openRematch();
    expect(await getGame(deps, gameId, b)).toMatchObject({ rematch: true, canDeclineRematch: true });
    expect(await getGame(deps, gameId, a)).toMatchObject({ rematch: true, canDeclineRematch: false });
    expect(await declineRematch(deps, gameId, b)).toMatchObject({ status: 'cancelled', lapsed: false, canDeclineRematch: false });
    const mine = (await listGames(deps, a)).find((g) => g.id === gameId);
    expect(mine).toMatchObject({ status: 'cancelled', myTurn: false, scores: null, winner: null });
    const { rows } = await deps.db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM games WHERE status IN ('waiting', 'active') AND (player0_id = $1 OR player1_id = $1)`,
      [a],
    );
    expect(rows[0]!.n).toBe(0);
    // Nichts wurde abgerechnet.
    const { rows: acc } = await deps.db.query<{ games_played: number }>('SELECT games_played FROM accounts WHERE id = $1', [a]);
    expect(acc[0]!.games_played).toBe(1);
  });

  it('lässt dem Einladenden das Spielen bis zur Ablehnung', async () => {
    const { a, b, gameId } = await openRematch();
    await playOut(deps, gameId, [a, b], [true, true], 4);
    expect((await getGame(deps, gameId, a)).view?.rounds[0]?.myAnswers).toHaveLength(3);
    await declineRematch(deps, gameId, b);
    await expectGameError(chooseCategory(deps, gameId, b, 'x'), 'invalid_state');
    await expectGameError(forfeitGame(deps, gameId, a), 'invalid_state');
  });

  it('geht danach nicht mehr, wenn der Eingeladene schon gespielt hat', async () => {
    const { a, b, gameId } = await openRematch();
    await playOut(deps, gameId, [a, b], [true, true], 5); // a fertig, b beantwortet eine Frage
    expect((await getGame(deps, gameId, b)).canDeclineRematch).toBe(false);
    await expectGameError(declineRematch(deps, gameId, b), 'invalid_state');
  });

  it('gilt nur für den Eingeladenen einer Revanche', async () => {
    const { a, gameId } = await openRematch();
    await expectGameError(declineRematch(deps, gameId, a), 'forbidden');
    const stranger = await makeAccount(deps.db);
    await expectGameError(declineRematch(deps, gameId, stranger), 'forbidden');
    const { gameId: plain, b } = await startedGame();
    await expectGameError(declineRematch(deps, plain, b), 'invalid_state');
    await expectGameError(declineRematch(deps, 'ffffffff-ffff-4fff-8fff-ffffffffffff', b), 'not_found');
  });

  it('lässt sich nicht wiederholen, erlaubt aber eine neue Revanche', async () => {
    const { a, b, gameId } = await openRematch();
    await declineRematch(deps, gameId, b);
    await expectGameError(declineRematch(deps, gameId, b), 'invalid_state');
    const again = await startRematch(deps, gameId, a);
    expect(again.gameId).not.toBe(gameId);
  });

  it('gilt nicht für Partien, die nicht als Revanche angelegt wurden', async () => {
    const { gameId, a, b } = await startedGame();
    expect(await getGame(deps, gameId, a)).toMatchObject({ rematch: false, canDeclineRematch: false });
    expect(await getGame(deps, gameId, b)).toMatchObject({ rematch: false, canDeclineRematch: false });
  });
});

describe('Freunde', () => {
  it('nimmt einen Gegner nach der Partie auf und zeigt ihn in der Partie als Freund', async () => {
    const a = await makeAccount(deps.db, { nickname: 'Alice' });
    const b = await makeAccount(deps.db, { nickname: 'Bob' });
    const gameId = await playFriendGame(deps, a, b, [true, false]);
    expect((await getGame(deps, gameId, a)).opponentIsFriend).toBe(false);
    await addFriend(deps, a, b);
    await addFriend(deps, a, b); // doppelt ist kein Fehler
    expect((await getGame(deps, gameId, a)).opponentIsFriend).toBe(true);
    // Die Liste gehört dem, der sie anlegt.
    expect((await getGame(deps, gameId, b)).opponentIsFriend).toBe(false);
    expect(await listFriends(deps, a)).toEqual([{ id: b, nickname: 'Bob', avatar: null, flame: 0, isGuest: false, gameId: null, record: { won: 1, lost: 0, drawn: 0 } }]);
    expect(await listFriends(deps, b)).toEqual([]);
  });

  it('nimmt einen Gegner schon während der laufenden Partie auf', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(deps, a);
    const { gameId } = await joinFriendGame(deps, inviteCode, b);
    expect(await getGame(deps, gameId, a)).toMatchObject({ status: 'active', opponentIsFriend: false });
    await addFriend(deps, a, b);
    expect(await getGame(deps, gameId, a)).toMatchObject({ status: 'active', opponentIsFriend: true });
    expect(await listFriends(deps, a)).toMatchObject([{ id: b, gameId }]);
  });

  it('nimmt nur Spieler auf, gegen die man gespielt hat, nicht sich selbst und keine Blockierten', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await expectGameError(addFriend(deps, a, a), 'rule_violation');
    await expectGameError(addFriend(deps, a, b), 'forbidden');
    // Eine offene Einladung ist noch keine gemeinsame Partie.
    await createFriendGame(deps, b);
    await expectGameError(addFriend(deps, a, b), 'forbidden');
    await expectGameError(addFriend(deps, a, '00000000-0000-4000-8000-000000000000'), 'not_found');
    await playFriendGame(deps, a, b, [true, false]);
    await deps.db.query('INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)', [b, a]);
    await expectGameError(addFriend(deps, a, b), 'blocked');
  });

  it('fordert einen Freund heraus: sofort eine Partie, der Herausforderer ist zuerst dran', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db, { nickname: 'Bob' });
    await playFriendGame(deps, a, b, [true, false]);
    await addFriend(deps, a, b);
    events.length = 0;
    const { gameId } = await challengeFriend(deps, a, b);
    const detail = await getGame(deps, gameId, a);
    expect(detail).toMatchObject({ status: 'active', mode: 'friend', opponent: { nickname: 'Bob' } });
    expect(detail.view?.turn).toMatchObject({ slot: detail.view?.mySlot, action: 'choose_category' });
    expect(events).toEqual([]);
    // Läuft schon eine, geht es dorthin, und die Liste zeigt sie.
    expect((await challengeFriend(deps, a, b)).gameId).toBe(gameId);
    expect((await listFriends(deps, a))[0]?.gameId).toBe(gameId);
  });

  it('fordert nur Freunde heraus und achtet auf Blockierung und Limit', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db, { guest: true, nickname: 'Gasti' });
    await expectGameError(challengeFriend(deps, a, b), 'not_found');
    await playFriendGame(deps, a, b, [true, false]);
    await addFriend(deps, a, b);
    for (let i = 0; i < GAME_CONFIG.maxActiveGamesGuest; i++) await createFriendGame(deps, b);
    await expect(challengeFriend(deps, a, b)).rejects.toMatchObject({ code: 'limit_reached', params: { name: 'Gasti' } });
    await deps.db.query('INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)', [b, a]);
    await expectGameError(challengeFriend(deps, a, b), 'blocked');
  });

  it('entfernt Freunde beim Entfernen, beim Blockieren und blendet gelöschte Konten aus', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const c = await makeAccount(deps.db);
    const d = await makeAccount(deps.db);
    for (const other of [b, c, d]) {
      await playFriendGame(deps, a, other, [true, false]);
      await addFriend(deps, a, other);
    }
    await removeFriend(deps, a, b);
    await blockAccount(deps, c, a);
    await deps.db.query('UPDATE accounts SET deleted_at = $2 WHERE id = $1', [d, env.clock.now]);
    expect(await listFriends(deps, a)).toEqual([]);
    await expectGameError(challengeFriend(deps, a, b), 'not_found');
  });
});

describe('Einladung und Beitritt', () => {
  it('erzeugt eine wartende Partie mit Einladungscode', async () => {
    const a = await makeAccount(deps.db, { nickname: 'Alice' });
    const { gameId, inviteCode } = await createFriendGame(deps, a);
    expect(inviteCode.length).toBeGreaterThanOrEqual(12);
    const detail = await getGame(deps, gameId, a);
    expect(detail.status).toBe('waiting');
    expect(detail.inviteCode).toBe(inviteCode);
    expect(detail.view).toBeNull();
    const invite = await getInvite(deps, inviteCode);
    expect(invite.creator.nickname).toBe('Alice');
    expect(invite.expired).toBe(false);
  });

  it('startet die Partie beim Beitritt, der Beitretende ist zuerst dran', async () => {
    const { gameId, a, b } = await startedGame();
    const detail = await getGame(deps, gameId, a);
    expect(detail.status).toBe('active');
    expect(detail.opponent?.nickname).toBe('Bob');
    expect(detail.view?.turn).toMatchObject({ slot: detail.view?.mySlot, action: 'choose_category' });
    expect(detail.view?.rounds).toHaveLength(6);
    expect((await getGame(deps, gameId, b)).opponent?.nickname).toBe('Alice');
    expect(events).toEqual([]);
  });

  it('verwendet den Code nur einmal', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const c = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(deps, a);
    await joinFriendGame(deps, inviteCode, b);
    await expectGameError(joinFriendGame(deps, inviteCode, c), 'not_found');
    await expectGameError(getInvite(deps, inviteCode), 'not_found');
  });

  it('verbietet Beitritt zur eigenen Einladung, unbekannte Codes und fremden Zugriff', async () => {
    const a = await makeAccount(deps.db);
    const { inviteCode, gameId } = await createFriendGame(deps, a);
    await expectGameError(joinFriendGame(deps, inviteCode, a), 'self_join');
    await expectGameError(joinFriendGame(deps, 'gibtsnicht', a), 'not_found');
    const stranger = await makeAccount(deps.db);
    await expectGameError(getGame(deps, gameId, stranger), 'forbidden');
  });

  it('respektiert Blockierungen in beide Richtungen', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await deps.db.query('INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)', [b, a]);
    const { inviteCode } = await createFriendGame(deps, a);
    await expectGameError(joinFriendGame(deps, inviteCode, b), 'blocked');
  });

  it('lässt Einladungen nach sieben Tagen verfallen', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(deps, a);
    env.clock.advance(7 * DAY + MINUTE);
    expect((await getInvite(deps, inviteCode)).expired).toBe(true);
    await expectGameError(joinFriendGame(deps, inviteCode, b), 'expired');
    expect((await processInactivity(deps)).invitesRemoved).toBe(1);
  });

  it('lässt den Einladenden die Einladung zurückziehen', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { gameId, inviteCode } = await createFriendGame(deps, a);
    await expectGameError(cancelWaitingGame(deps, gameId, b), 'forbidden');
    await cancelWaitingGame(deps, gameId, a);
    await expectGameError(getInvite(deps, inviteCode), 'not_found');
  });

  it('begrenzt Gäste auf fünf gleichzeitige Partien, registrierte Konten auf mehr', async () => {
    const guest = await makeAccount(deps.db, { guest: true });
    for (let i = 0; i < GAME_CONFIG.maxActiveGamesGuest; i++) await createFriendGame(deps, guest);
    await expectGameError(createFriendGame(deps, guest), 'limit_reached');

    const registered = await makeAccount(deps.db);
    for (let i = 0; i <= GAME_CONFIG.maxActiveGamesGuest; i++) await createFriendGame(deps, registered);
  });

  it('zählt beim Beitritt ebenfalls das Limit des Beitretenden', async () => {
    const guest = await makeAccount(deps.db, { guest: true });
    for (let i = 0; i < GAME_CONFIG.maxActiveGamesGuest; i++) await createFriendGame(deps, guest);
    const host = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(deps, host);
    await expectGameError(joinFriendGame(deps, inviteCode, guest), 'limit_reached');
  });

  it('startet nicht ohne ausreichend Fragen', async () => {
    await deps.db.query("UPDATE questions SET status = 'removed'");
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(deps, a);
    await expectGameError(joinFriendGame(deps, inviteCode, b), 'not_enough_questions');
  });

  it('zählt die spielbaren Kategorien höchstens einmal je Minute', async () => {
    await startedGame();
    await deps.db.query("UPDATE questions SET status = 'removed'");
    env.clock.advance(MINUTE - 1);
    await startedGame(); // noch die gemerkte Liste
    env.clock.advance(1);
    await expectGameError(startedGame(), 'not_enough_questions');
  });

  it('bietet nur Kategorien mit genug Fragen an', async () => {
    // Alle außer drei Kategorien haben nur noch 5 freigegebene Fragen, das Minimum ist 6.
    await deps.db.query(
      `UPDATE questions SET status = 'removed' WHERE id IN (
         SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY category_id ORDER BY id) AS rn
                           FROM questions WHERE category_id NOT IN ('geografie','geschichte','sport')) t
          WHERE rn <= 3)`,
    );
    const { gameId, a } = await startedGame();
    const view = (await getGame(deps, gameId, a)).view!;
    const offered = new Set(view.rounds.flatMap((r) => r.categoryChoices));
    expect([...offered].sort()).toEqual(['geografie', 'geschichte', 'sport']);
  });
});

describe('Spielzüge', () => {
  it('liefert Fragen ohne die richtige Antwort und prüft die Reihenfolge', async () => {
    const { gameId, a, b } = await startedGame();
    const state = await readState(gameId);
    const choice = state.rounds[0]!.categoryChoices[1]!;

    await expectGameError(chooseCategory(deps, gameId, b, choice), 'rule_violation');
    await expectGameError(chooseCategory(deps, gameId, a, 'unbekannt'), 'rule_violation');
    const detail = await chooseCategory(deps, gameId, a, choice);
    expect(detail.view?.rounds[0]?.categoryId).toBe(choice);
    expect(JSON.stringify(detail.view)).not.toContain('correctIndex');

    const q = await startQuestion(deps, gameId, a);
    expect(q.answers).toHaveLength(4);
    expect(q.text).toContain(choice);
    expect(q.secondsLimit).toBe(20);
    expect(JSON.stringify(q)).not.toContain('correct');
    await expectGameError(startQuestion(deps, gameId, b), 'invalid_state');
  });

  it('verlangt das Abrufen der Frage vor der Antwort', async () => {
    const { gameId, a } = await startedGame();
    const state = await readState(gameId);
    await chooseCategory(deps, gameId, a, state.rounds[0]!.categoryChoices[0]!);
    await expectGameError(submitAnswer(deps, gameId, a, 0), 'invalid_state');
  });

  it('misst die Zeit serverseitig und zählt zu späte Antworten als falsch', async () => {
    const { gameId, a } = await startedGame();
    const state = await readState(gameId);
    await chooseCategory(deps, gameId, a, state.rounds[0]!.categoryChoices[0]!);
    const correct = await shownIndex(deps.db, gameId, 0, 0, 0, (await readState(gameId)).rounds[0]!.questions[0]!.correctIndex);

    await startQuestion(deps, gameId, a);
    env.clock.advance(5_000);
    const mid = await startQuestion(deps, gameId, a);
    expect(mid.secondsLeft).toBe(15); // der erneute Abruf startet die Uhr nicht neu

    env.clock.advance(17_000); // insgesamt 22 s, über Limit plus Toleranz
    const late = await submitAnswer(deps, gameId, a, correct);
    expect(late.correct).toBe(false);
    expect(late.timedOut).toBe(true);
  });

  it('wertet rechtzeitige richtige Antworten und gibt die richtige Antwort erst danach preis', async () => {
    const { gameId, a } = await startedGame();
    const state = await readState(gameId);
    await chooseCategory(deps, gameId, a, state.rounds[0]!.categoryChoices[0]!);
    const correct = await shownIndex(deps.db, gameId, 0, 0, 0, (await readState(gameId)).rounds[0]!.questions[0]!.correctIndex);
    await startQuestion(deps, gameId, a);
    env.clock.advance(3_000);
    const res = await submitAnswer(deps, gameId, a, correct);
    expect(res).toMatchObject({ correct: true, timedOut: false, correctIndex: correct });
    expect(res.game.view?.rounds[0]?.myAnswers[0]?.correct).toBe(true);
  });

  it('zeigt nach der eigenen Antwort, was der Gegner gewählt hat, in der eigenen Reihenfolge', async () => {
    const { gameId, a, b } = await startedGame();
    await chooseCategory(deps, gameId, a, (await readState(gameId)).rounds[0]!.categoryChoices[0]!);
    // A wählt die gespeicherte Antwort 2, lässt bei Frage 2 die Zeit ablaufen und beantwortet Frage 3.
    await startQuestion(deps, gameId, a);
    const first = await submitAnswer(deps, gameId, a, await shownIndex(deps.db, gameId, 0, 0, 0, 2));
    expect(first.opponentAnswer).toBeNull();
    await startQuestion(deps, gameId, a);
    await submitAnswer(deps, gameId, a, null);
    await startQuestion(deps, gameId, a);
    await submitAnswer(deps, gameId, a, 0);

    await startQuestion(deps, gameId, b);
    const seen = await submitAnswer(deps, gameId, b, 0);
    expect(seen.opponentAnswer).toEqual({ choice: await shownIndex(deps.db, gameId, 1, 0, 0, 2) });
    await startQuestion(deps, gameId, b);
    expect((await submitAnswer(deps, gameId, b, 0)).opponentAnswer).toEqual({ choice: null });
  });

  it('erlaubt keine Antwort desselben Spielers doppelt auf dieselbe Frage', async () => {
    const { gameId, a } = await startedGame();
    const state = await readState(gameId);
    await chooseCategory(deps, gameId, a, state.rounds[0]!.categoryChoices[0]!);
    await startQuestion(deps, gameId, a);
    await submitAnswer(deps, gameId, a, 0);
    // Die nächste Frage wurde noch nicht gestartet, ein Replay schlägt fehl.
    await expectGameError(submitAnswer(deps, gameId, a, 0), 'invalid_state');
  });

  it('wechselt nach dem Chooser zum Gegner und benachrichtigt ihn', async () => {
    const { gameId, a, b } = await startedGame();
    events.length = 0;
    await playTurn(gameId, [a, b], true); // wählen
    for (let i = 0; i < 3; i++) await playTurn(gameId, [a, b], true);
    expect(events).toEqual([{ accountId: b, gameId, kind: 'your_turn' }]);
    expect((await getGame(deps, gameId, b)).view?.turn).toMatchObject({ slot: 1, action: 'answer' });
  });

  it('spielt eine ganze Partie bis zum Sieger', async () => {
    const { gameId, a, b } = await startedGame();
    events.length = 0;
    // 6 Runden: je 1x wählen + 6 Antworten. Alice antwortet immer richtig, Bob immer falsch.
    let guard = 0;
    while ((await getGame(deps, gameId, a)).status === 'active') {
      const state = await readState(gameId);
      const actor = currentActor(state)!;
      await playTurn(gameId, [a, b], actor.slot === 0);
      if (++guard > 100) throw new Error('Partie endet nicht');
    }
    const final = await getGame(deps, gameId, a);
    expect(final.status).toBe('finished');
    expect(final.view?.winner).toBe(0);
    expect(final.view?.scores).toEqual([18, 0]);
    expect(final.eloChange).toBe(16); // auch eine Freundespartie ändert Elo
    expect(events.at(-1)).toEqual({ accountId: b, gameId, kind: 'game_finished' });

    const { rows } = await deps.db.query('SELECT games_played FROM accounts WHERE id IN ($1, $2) ORDER BY id', [a, b]);
    expect(rows.map((r) => r.games_played)).toEqual([1, 1]);
    const game = (await deps.db.query('SELECT winner, finished_at FROM games WHERE id = $1', [gameId])).rows[0]!;
    expect(game.winner).toBe('0');
    expect(game.finished_at).not.toBeNull();
    // Beendete Partien lassen keine Züge mehr zu.
    await expectGameError(startQuestion(deps, gameId, a), 'invalid_state');
  });

  it('verwendet in einer Partie keine Frage und keine Kategorie doppelt und vermeidet bereits gesehene Fragen', async () => {
    const { gameId, a, b } = await startedGame();
    let guard = 0;
    while ((await getGame(deps, gameId, a)).status === 'active') {
      await playTurn(gameId, [a, b], true);
      if (++guard > 100) throw new Error('Partie endet nicht');
    }
    const state = await readState(gameId);
    const ids = state.rounds.flatMap((r) => r.questions.map((q) => q.id));
    expect(ids).toHaveLength(18);
    expect(new Set(ids).size).toBe(18);
    // Auch jede Kategorie nur einmal, obwohl immer die erste angebotene gewählt wird.
    const categories = state.rounds.map((r) => r.categoryId);
    expect(new Set(categories).size).toBe(6);

    const seen = await deps.db.query('SELECT count(*)::int AS n FROM seen_questions WHERE account_id = $1', [a]);
    expect(seen.rows[0]!.n).toBe(18);
  });

  it('nimmt ungesehene Fragen, auch wenn der Gegner die anderen gesehen hat und in anderen Kategorien viel gesehen ist', async () => {
    const { gameId, a, b } = await startedGame();
    const category = (await readState(gameId)).rounds[0]!.categoryChoices[0]!;
    // Der Gegner kennt alle Fragen der Kategorie bis auf drei, Alice alle Fragen der anderen Kategorien.
    const { rows } = await deps.db.query<{ id: string; category_id: string }>('SELECT id, category_id FROM questions ORDER BY id');
    const inCategory = rows.filter((r) => r.category_id === category).map((r) => r.id);
    const unseen = inCategory.slice(0, 3);
    for (const r of rows) {
      const viewer = r.category_id === category ? (unseen.includes(r.id) ? null : b) : a;
      if (viewer) await deps.db.query('INSERT INTO seen_questions (account_id, question_id, seen_at) VALUES ($1, $2, $3)', [viewer, r.id, env.clock.now]);
    }

    await chooseCategory(deps, gameId, a, category);
    const picked = (await readState(gameId)).rounds[0]!.questions.map((q) => q.id);
    expect(picked.sort()).toEqual([...unseen].sort());
    const seenByBoth = await deps.db.query(
      'SELECT count(DISTINCT account_id)::int AS n FROM seen_questions WHERE question_id = ANY($1::uuid[])',
      [picked],
    );
    expect(seenByBoth.rows[0]!.n).toBe(2);
  });

  it('stellt und wertet eine Frage in der Fassung vom Rundenbeginn, auch nach einer Korrektur', async () => {
    const { gameId, a } = await startedGame();
    await chooseCategory(deps, gameId, a, (await readState(gameId)).rounds[0]!.categoryChoices[0]!);
    const q = (await readState(gameId)).rounds[0]!.questions[0]!;
    // Während der Runde wird eine Korrektur angenommen: neuer Text, andere richtige Antwort.
    await deps.db.query(
      `INSERT INTO question_versions (question_id, version, text, answers, correct_index)
       VALUES ($1, 2, 'Korrigierte Frage?', ARRAY['W','X','Y','Z'], $2)`,
      [q.id, (q.correctIndex + 1) % 4],
    );
    await deps.db.query('UPDATE questions SET current_version = 2 WHERE id = $1', [q.id]);

    const shown = await startQuestion(deps, gameId, a);
    expect(shown.text).not.toBe('Korrigierte Frage?');
    expect(shown.answers).not.toContain('W');
    const res = await submitAnswer(deps, gameId, a, await shownIndex(deps.db, gameId, 0, 0, 0, q.correctIndex));
    expect(res.correct).toBe(true);
  });

  it('lässt Aufgabe zu und wertet sie als Niederlage', async () => {
    const { gameId, a, b } = await startedGame();
    events.length = 0;
    const detail = await forfeitGame(deps, gameId, b);
    expect(detail.status).toBe('forfeited');
    expect(detail.view?.winner).toBe(0);
    expect(events).toEqual([{ accountId: a, gameId, kind: 'game_finished' }]);
    await expectGameError(forfeitGame(deps, gameId, a), 'invalid_state');
  });

  it('übersteht eine fehlerhafte Benachrichtigung', async () => {
    const failing: GameDeps = { ...deps, notifier: { notify: async () => { throw new Error('Push kaputt'); } } };
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(failing, a);
    await expect(joinFriendGame(failing, inviteCode, b)).resolves.toBeTruthy();
  });
});

describe('Übersicht', () => {
  it('zeigt, wer am Zug ist, und sortiert laufende Partien nach vorn', async () => {
    const { gameId, a, b } = await startedGame();
    const done = await startedGame();
    await forfeitGame(deps, done.gameId, done.b);

    const forA = await listGames(deps, a);
    expect(forA).toHaveLength(1);
    expect(forA[0]).toMatchObject({ id: gameId, status: 'active', myTurn: true, mySlot: 0 });
    const forB = await listGames(deps, b);
    expect(forB[0]).toMatchObject({ myTurn: false, mySlot: 1 });

    const forDone = await listGames(deps, done.a);
    expect(forDone[0]).toMatchObject({ status: 'forfeited', winner: 0 });
  });

  it('zeigt gelöschte Gegner als fehlend an', async () => {
    const { gameId, a, b } = await startedGame();
    await deps.db.query('DELETE FROM accounts WHERE id = $1', [b]);
    const detail = await getGame(deps, gameId, a);
    expect(detail.opponent).toBeNull();
  });

  it('nennt in der Liste den Gegner jeder Partie, gelöschte nicht', async () => {
    const { a, b } = await startedGame();
    const second = await startedGame();
    await forfeitGame(deps, second.gameId, second.a);

    const [forA] = await listGames(deps, a);
    expect(forA!.opponent).toMatchObject({ id: b, nickname: 'Bob', isGuest: false });
    const [forB] = await listGames(deps, b);
    expect(forB!.opponent).toMatchObject({ id: a, nickname: 'Alice' });

    await deps.db.query('UPDATE accounts SET deleted_at = $2 WHERE id = $1', [second.b, env.clock.now]);
    const [forSecondA] = await listGames(deps, second.a);
    expect(forSecondA!.opponent).toBeNull();
  });
});

describe('Erinnerung an abwesende Spieler', () => {
  const seen = (id: string) => deps.db.query('UPDATE accounts SET last_active_at = $2 WHERE id = $1', [id, env.clock.now]);

  it('kommt nach 12 Stunden, einmal pro Abwesenheit', async () => {
    const { gameId, a } = await startedGame();
    events.length = 0;

    // `last_active_at` ist nur auf eine Stunde genau; früher als 12 Stunden darf nichts kommen.
    env.clock.advance(12 * HOUR);
    expect(await remindIdlePlayers(deps)).toBe(0);

    env.clock.advance(1 * HOUR + 1000);
    expect(await remindIdlePlayers(deps)).toBe(1);
    expect(events).toEqual([{ accountId: a, gameId, kind: 'idle' }]);
    expect(await remindIdlePlayers(deps)).toBe(0);

    // Wer wieder da war und erneut verschwindet, wird erneut erinnert.
    env.clock.advance(HOUR);
    await seen(a);
    env.clock.advance(14 * HOUR);
    expect(await remindIdlePlayers(deps)).toBe(1);
  });

  it('erinnert nur, wer am Zug ist, und erst, wenn der Zug 12 Stunden offen ist', async () => {
    const { gameId, a, b } = await startedGame();
    await seen(a);
    events.length = 0;

    // b ist lange weg, aber a ist am Zug.
    env.clock.advance(20 * HOUR);
    await seen(a);
    expect(await remindIdlePlayers(deps)).toBe(0);

    // a spielt seine Runde; b bekommt „Du bist dran“ und nicht gleich noch die Erinnerung hinterher.
    await playOut(deps, gameId, [a, b], [true, true], 4);
    events.length = 0;
    expect(await remindIdlePlayers(deps)).toBe(0);

    env.clock.advance(12 * HOUR);
    await seen(a);
    expect(await remindIdlePlayers(deps)).toBe(1);
    expect(events).toEqual([{ accountId: b, gameId, kind: 'idle' }]);
  });

  it('erinnert nicht an beendete Partien oder offene Einladungen', async () => {
    const { gameId, a } = await startedGame();
    await forfeitGame(deps, gameId, a);
    const waiting = await makeAccount(deps.db);
    await createFriendGame(deps, waiting);
    events.length = 0;

    env.clock.advance(14 * HOUR);
    expect(await remindIdlePlayers(deps)).toBe(0);
    expect(events).toEqual([]);
  });

  it('schickt eine Nachricht, zu der Partie, die am längsten auf den Spieler wartet', async () => {
    const first = await startedGame();
    env.clock.advance(HOUR);
    // Zweite Partie, in der derselbe Spieler beginnt.
    const other = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(deps, other);
    await joinFriendGame(deps, inviteCode, first.a);
    events.length = 0;

    env.clock.advance(14 * HOUR);
    expect(await remindIdlePlayers(deps)).toBe(1);
    expect(events).toEqual([{ accountId: first.a, gameId: first.gameId, kind: 'idle' }]);
  });
});

describe('Inaktivität', () => {
  it('erinnert nach 24 Stunden einmalig und lässt nach 72 Stunden verfallen', async () => {
    const { gameId, a, b } = await startedGame();
    // Runde 1 beide, Runde 2 beginnt b: Danach ist wieder a am Zug.
    await playOut(deps, gameId, [a, b], [true, true], 11);
    events.length = 0;

    env.clock.advance(23 * HOUR);
    expect(await processInactivity(deps)).toMatchObject({ reminded: 0, expired: 0 });

    env.clock.advance(2 * HOUR);
    expect(await processInactivity(deps)).toMatchObject({ reminded: 1, expired: 0 });
    expect(events).toEqual([{ accountId: a, gameId, kind: 'reminder' }]);
    // Zweiter Lauf erinnert nicht erneut.
    expect(await processInactivity(deps)).toMatchObject({ reminded: 0 });

    env.clock.advance(48 * HOUR);
    expect(await processInactivity(deps)).toMatchObject({ expired: 1 });
    const detail = await getGame(deps, gameId, b);
    expect(detail.status).toBe('forfeited');
    expect(detail.view?.winner).toBe(1); // Bob gewinnt, Alice war am Zug und hat nicht gespielt
    expect(events.at(-1)).toEqual({ accountId: b, gameId, kind: 'game_finished' });
  });

  it('warnt bei Zufallspartien nach 20 Stunden und bricht sie nach 24 ab, solange die erste Runde fehlt', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await findRandomOpponent(deps, b);
    const { gameId } = (await findRandomOpponent(deps, a)) as { gameId: string };
    events.length = 0;
    env.clock.advance(19 * HOUR);
    expect(await processInactivity(deps)).toMatchObject({ reminded: 0, expired: 0 });
    env.clock.advance(HOUR);
    expect(await processInactivity(deps)).toMatchObject({ reminded: 1, expired: 0 });
    expect(events).toEqual([{ accountId: a, gameId, kind: 'last_call' }]);
    expect(await processInactivity(deps)).toMatchObject({ reminded: 0, expired: 0 });
    env.clock.advance(4 * HOUR);
    expect(await processInactivity(deps)).toMatchObject({ reminded: 0, expired: 1 });
    expect(await getGame(deps, gameId, b)).toMatchObject({ status: 'cancelled', lapsed: true });
  });

  it('warnt 4 Stunden vor dem Verfall noch einmal, auch bei jedem neuen Zug wieder', async () => {
    const { gameId, a, b } = await startedGame();
    events.length = 0;
    env.clock.advance(25 * HOUR);
    await processInactivity(deps);

    env.clock.advance(42 * HOUR);
    expect(await processInactivity(deps)).toMatchObject({ reminded: 0, expired: 0 });
    env.clock.advance(HOUR);
    expect(await processInactivity(deps)).toMatchObject({ reminded: 1, expired: 0 });
    expect(events.map((e) => e.kind)).toEqual(['reminder', 'last_call']);
    expect(events.at(-1)).toEqual({ accountId: a, gameId, kind: 'last_call' });
    expect(await processInactivity(deps)).toMatchObject({ reminded: 0 });

    // Nach den Zügen von a gilt die Warnung für b neu.
    await playOut(deps, gameId, [a, b], [true, true], 4);
    events.length = 0;
    env.clock.advance(69 * HOUR);
    expect(await processInactivity(deps)).toMatchObject({ reminded: 1, expired: 0 });
    expect(events).toEqual([{ accountId: b, gameId, kind: 'last_call' }]);
  });

  it('bricht eine Partie ohne gemeinsame erste Runde ab, statt sie zu werten', async () => {
    const { gameId, a, b } = await startedGame();
    // a spielt die erste Runde, b beantwortet zwei von drei Fragen und verschwindet.
    await playOut(deps, gameId, [a, b], [true, false], 6);
    events.length = 0;
    env.clock.advance(73 * HOUR);
    expect(await processInactivity(deps)).toMatchObject({ expired: 1 });

    expect(await getGame(deps, gameId, a)).toMatchObject({ status: 'cancelled', lapsed: true, canDeclineRematch: false });
    for (const id of [a, b]) {
      expect((await listGames(deps, id))[0]).toMatchObject({ status: 'cancelled', lapsed: true, myTurn: false, scores: null, winner: null });
      const { rows } = await deps.db.query<{ games_played: number; xp: number }>('SELECT games_played, xp FROM accounts WHERE id = $1', [id]);
      // Die Partie bringt nichts; der Serien-Bonus der eigenen Antworten gehört zum Tag und bleibt.
      expect(rows[0]).toEqual({ games_played: 0, xp: 2 });
      expect(await getPlayerStats(deps.db, id, '2026-01-01')).toMatchObject({ played: 0, answers: 0 });
    }
    expect(events).toEqual([{ accountId: a, gameId, kind: 'game_finished' }]);
    // Ein zweiter Lauf fasst die Partie nicht mehr an.
    expect(await processInactivity(deps)).toMatchObject({ expired: 0 });
  });

  it('wertet Aufgeben auch vor der ersten Runde als Niederlage', async () => {
    const { gameId, a, b } = await startedGame();
    await forfeitGame(deps, gameId, a);
    expect(await getGame(deps, gameId, b)).toMatchObject({ status: 'forfeited', lapsed: false });
    expect(await getPlayerStats(deps.db, a, '2026-01-01')).toMatchObject({ played: 1, lost: 1 });
  });

  it('nimmt sich nur Partien vor, bei denen etwas fällig ist', async () => {
    const quiet = await startedGame();
    env.clock.advance(25 * HOUR);
    const fresh = await startedGame();
    events.length = 0;

    // Die frische Partie ist noch nicht dran; ihr Zustand bleibt unberührt.
    const before = await readState(fresh.gameId);
    expect(await processInactivity(deps)).toMatchObject({ reminded: 1, expired: 0 });
    expect(events).toEqual([{ accountId: quiet.a, gameId: quiet.gameId, kind: 'reminder' }]);
    expect(await readState(fresh.gameId)).toEqual(before);

    // Erinnert und noch nicht verfallen: nichts zu tun. Danach verfallen beide nacheinander.
    expect(await processInactivity(deps)).toMatchObject({ reminded: 0, expired: 0 });
    env.clock.advance(48 * HOUR);
    expect(await processInactivity(deps)).toMatchObject({ reminded: 1, expired: 1 });
  });

  it('setzt die Uhr bei jedem Zug zurück', async () => {
    const { gameId, a } = await startedGame();
    env.clock.advance(60 * HOUR);
    const state = await readState(gameId);
    await chooseCategory(deps, gameId, a, state.rounds[0]!.categoryChoices[0]!);
    env.clock.advance(60 * HOUR);
    expect(await processInactivity(deps)).toMatchObject({ expired: 0, reminded: 1 });
  });
});

describe('Fehlerklasse', () => {
  it('ist von Regel-Fehlern unterscheidbar', async () => {
    const a = await makeAccount(deps.db);
    try {
      await getGame(deps, '00000000-0000-0000-0000-000000000000', a);
    } catch (err) {
      expect(err).toBeInstanceOf(GameError);
    }
  });
});

describe('Prüfung einer abgeschlossenen Runde', () => {
  const load = async (gameId: string) => (await deps.db.query('SELECT state FROM games WHERE id = $1', [gameId])).rows[0]!.state as GameState;

  it('liefert erst nach der eigenen vollständigen Runde Fragen, Antworten und eigene Wahl', async () => {
    const { gameId, a, b } = await startedGame();
    await expect(getRoundReview(deps, gameId, a, 0)).rejects.toMatchObject({ code: 'invalid_state' });
    await chooseCategory(deps, gameId, a, (await load(gameId)).rounds[0]!.categoryChoices[0]!);
    const st = await load(gameId);
    for (let i = 0; i < 3; i++) {
      await startQuestion(deps, gameId, a);
      await expect(getRoundReview(deps, gameId, a, 0)).rejects.toMatchObject({ code: 'invalid_state' });
      await submitAnswer(deps, gameId, a, i === 0 ? null : await shownIndex(deps.db, gameId, 0, 0, i, st.rounds[0]!.questions[i]!.correctIndex));
    }
    env.clock.advance(2 * HOUR); // Zeit spielt keine Rolle mehr
    const review = await getRoundReview(deps, gameId, a, 0);
    expect(review).toHaveLength(3);
    expect(review[0]).toMatchObject({ myChoice: null, correct: false, categoryId: st.rounds[0]!.categoryId });
    expect(review[1]).toMatchObject({ correct: true, correctIndex: st.rounds[0]!.questions[1]!.correctIndex });
    expect(review[1]!.answers).toHaveLength(4);
    expect(review.map((q) => q.opponentAnswer)).toEqual([null, null, null]);
    // Der Gegner hat die Runde noch nicht gespielt und darf die Fragen nicht sehen.
    await expect(getRoundReview(deps, gameId, b, 0)).rejects.toMatchObject({ code: 'invalid_state' });
    await expect(getRoundReview(deps, gameId, a, 1)).rejects.toMatchObject({ code: 'invalid_state' });
  });

  it('zeigt im Rückblick, was der Gegner gewählt hat, in derselben Reihenfolge wie die Antworten', async () => {
    const { gameId, a, b } = await startedGame();
    await chooseCategory(deps, gameId, a, (await load(gameId)).rounds[0]!.categoryChoices[0]!);
    for (let i = 0; i < 3; i++) {
      await startQuestion(deps, gameId, a);
      await submitAnswer(deps, gameId, a, i === 1 ? null : await shownIndex(deps.db, gameId, 0, 0, i, 2));
    }
    await startQuestion(deps, gameId, b);
    await submitAnswer(deps, gameId, b, await shownIndex(deps.db, gameId, 1, 0, 0, 3));
    // A sieht B erst bei den Fragen, die B schon gespielt hat.
    expect((await getRoundReview(deps, gameId, a, 0)).map((q) => q.opponentAnswer)).toEqual([{ choice: 3 }, null, null]);
    for (let i = 1; i < 3; i++) {
      await startQuestion(deps, gameId, b);
      await submitAnswer(deps, gameId, b, 0);
    }
    expect((await getRoundReview(deps, gameId, b, 0)).map((q) => q.opponentAnswer)).toEqual([{ choice: 2 }, { choice: null }, { choice: 2 }]);
  });
});

describe('Gemischte Antworten', () => {
  const stored = async (questionId: string) =>
    (await deps.db.query<{ answers: string[]; correct_index: number }>(
      `SELECT v.answers, v.correct_index FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version WHERE q.id = $1`,
      [questionId],
    )).rows[0]!;

  it('zeigt die Antworten gemischt, wertet die angezeigte Position und nennt die richtige in Anzeige-Reihenfolge', async () => {
    const { gameId, a } = await startedGame();
    await chooseCategory(deps, gameId, a, (await readState(gameId)).rounds[0]!.categoryChoices[0]!);
    const shown = await startQuestion(deps, gameId, a);
    const db = await stored(shown.questionId);
    expect([...shown.answers].sort()).toEqual([...db.answers].sort());
    // Erneutes Laden (z. B. Seite neu geladen) zeigt dieselbe Reihenfolge.
    expect((await startQuestion(deps, gameId, a)).answers).toEqual(shown.answers);

    const choice = shown.answers.indexOf(db.answers[db.correct_index]!);
    const res = await submitAnswer(deps, gameId, a, choice);
    expect(res.correct).toBe(true);
    expect(res.correctIndex).toBe(choice);
    // Gespeichert wird die Wahl im Original-Index, damit Auswertung und Prüfung stimmen.
    expect((await readState(gameId)).rounds[0]!.answers[0][0]!.choice).toBe(db.correct_index);
  });

  it('wertet eine falsche angezeigte Antwort als falsch und gibt die richtige Position zurück', async () => {
    const { gameId, a } = await startedGame();
    await chooseCategory(deps, gameId, a, (await readState(gameId)).rounds[0]!.categoryChoices[0]!);
    const shown = await startQuestion(deps, gameId, a);
    const db = await stored(shown.questionId);
    const right = shown.answers.indexOf(db.answers[db.correct_index]!);
    const res = await submitAnswer(deps, gameId, a, (right + 1) % 4);
    expect(res).toMatchObject({ correct: false, correctIndex: right });
  });

  it('mischt für jeden Spieler und jede Frage anders', async () => {
    const { gameId, a, b } = await startedGame();
    const ids: [string, string] = [a, b];
    const orders: [string[], string[]] = [[], []];
    for (let guard = 0; guard < 100; guard++) {
      const st = await readState(gameId);
      if (st.status !== 'active') break;
      const actor = currentActor(st)!;
      if (actor.action === 'choose_category') {
        await chooseCategory(deps, gameId, ids[actor.slot], st.rounds[actor.roundIndex]!.categoryChoices[0]!);
        continue;
      }
      const shown = await startQuestion(deps, gameId, ids[actor.slot]);
      orders[actor.slot].push(shown.answers.join('|'));
      await submitAnswer(deps, gameId, ids[actor.slot], 0);
    }
    expect(orders[0]).toHaveLength(18);
    // Dieselben Fragen erscheinen bei beiden Spielern meist in anderer Reihenfolge.
    const same = orders[0].filter((o, i) => o === orders[1][i]).length;
    expect(same).toBeLessThan(9);
    // Die richtige Antwort steht nicht immer an derselben Stelle.
    const firstPositions = new Set(orders[0].map((o) => o.split('|')[0]));
    expect(firstPositions.size).toBeGreaterThan(1);
  });

  it('zeigt bei der Rundenprüfung die gespeicherte Reihenfolge (für Meldungen und Korrekturen)', async () => {
    const { gameId, a } = await startedGame();
    await chooseCategory(deps, gameId, a, (await readState(gameId)).rounds[0]!.categoryChoices[0]!);
    for (let i = 0; i < 3; i++) {
      await startQuestion(deps, gameId, a);
      await submitAnswer(deps, gameId, a, 0);
    }
    const review = await getRoundReview(deps, gameId, a, 0);
    for (const q of review) {
      const db = await stored(q.questionId);
      expect(q.answers).toEqual(db.answers);
      expect(q.correctIndex).toBe(db.correct_index);
    }
  });
});

describe('Sprache der Partie', () => {
  async function englishGame(): Promise<{ gameId: string; a: string; b: string }> {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(deps, b, 'en');
    const { gameId } = await joinFriendGame(deps, inviteCode, a);
    return { gameId, a, b };
  }

  it('startet ohne englische Fragen keine englische Partie', async () => {
    await expectGameError(englishGame(), 'not_enough_questions');
  });

  it('bietet nur Kategorien und Fragen der Partiesprache an', async () => {
    await seedQuestions(deps.db, 20, ['geografie', 'sport', 'musik', 'film'], 'en');
    const { gameId, a, b } = await englishGame();
    const { rows } = await deps.db.query('SELECT language FROM games WHERE id = $1', [gameId]);
    expect(rows[0]!.language).toBe('en');

    for (let guard = 0; guard < 100; guard++) {
      const state = await readState(gameId);
      if (state.status !== 'active') break;
      const actor = currentActor(state)!;
      const account = actor.slot === 0 ? a : b;
      if (actor.action === 'choose_category') {
        const choices = state.rounds[actor.roundIndex]!.categoryChoices;
        expect(['geografie', 'sport', 'musik', 'film']).toEqual(expect.arrayContaining(choices));
        await chooseCategory(deps, gameId, account, choices[0]!);
      } else {
        const q = await startQuestion(deps, gameId, account);
        expect(q.text).toMatch(/^Question en /);
        await submitAnswer(deps, gameId, account, 0);
      }
    }
    expect((await readState(gameId)).status).toBe('finished');
  });

  it('nimmt unbekannte Sprachen als Voreinstellung', async () => {
    const a = await makeAccount(deps.db);
    const { gameId } = await createFriendGame(deps, a, 'xx');
    const { rows } = await deps.db.query('SELECT language FROM games WHERE id = $1', [gameId]);
    expect(rows[0]!.language).toBe('de');
  });
});
