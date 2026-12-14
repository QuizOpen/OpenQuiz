import { beforeEach, describe, expect, it } from 'vitest';
import { getAccount } from '../src/auth';
import {
  createFriendGame,
  getGame,
  joinFriendGame,
  listFriends,
  listGames,
  addFriend,
  processInactivity,
  remindIdlePlayers,
  warnStreaks,
  type GameDeps,
  type NotificationKind,
} from '../src/games';
import { getLeaderboard, getPlayerStats, setStreakWarning } from '../src/progression';
import { createTestEnv, makeAccount, playFriendGame, seedQuestions, type TestEnv } from './helpers';

const HOUR = 3_600_000;

let env: TestEnv;
let deps: GameDeps;
let events: { accountId: string; kind: NotificationKind }[];

beforeEach(async () => {
  env = await createTestEnv();
  events = [];
  deps = {
    db: env.deps.db,
    now: env.deps.now,
    rng: env.deps.rng,
    notifier: { notify: async ({ accountId, kind }) => void events.push({ accountId, kind }) },
  };
  await seedQuestions(deps.db);
  // 19:30 Uhr in Berlin am 1. Januar 2026.
  env.clock.now = new Date('2026-01-01T18:30:00Z');
});

const setStreak = (id: string, days: number, lastPlayedOn: string, shields = 0) =>
  deps.db.query('UPDATE accounts SET streak_days = $2, last_played_on = $3, streak_shields = $4 WHERE id = $1', [id, days, lastPlayedOn, shields]);

/** `a` ist am Zug und hat gestern zuletzt geantwortet. */
async function atTurn(days = 5): Promise<{ a: string; b: string; gameId: string }> {
  const a = await makeAccount(deps.db);
  const b = await makeAccount(deps.db);
  const { inviteCode } = await createFriendGame(deps, b);
  const { gameId } = await joinFriendGame(deps, inviteCode, a);
  await setStreak(a, days, '2025-12-31');
  events = [];
  return { a, b, gameId };
}

const warned = () => events.filter((e) => e.kind === 'streak').map((e) => e.accountId);

describe('Warnung vor dem Ende der Serie', () => {
  it('warnt ab 19 Uhr einmal am Tag, wer am Zug ist und heute nichts beantwortet hat', async () => {
    const { a } = await atTurn();
    env.clock.now = new Date('2026-01-01T17:59:00Z');
    expect(await warnStreaks(deps)).toBe(0);
    env.clock.now = new Date('2026-01-01T18:00:00Z');
    expect(await warnStreaks(deps)).toBe(1);
    expect(warned()).toEqual([a]);
    expect(await warnStreaks(deps)).toBe(0);
    // Am nächsten Abend ist die Serie ohne Schutztag gerissen.
    env.clock.advance(24 * HOUR);
    expect(await warnStreaks(deps)).toBe(0);
  });

  it('warnt nachts nicht', async () => {
    await atTurn();
    env.clock.now = new Date('2026-01-01T21:00:00Z'); // 22:00 Uhr
    expect(await warnStreaks(deps)).toBe(0);
  });

  it('warnt nicht bei kurzer Serie, nach heutiger Antwort, ausgeschaltet oder ohne offenen Zug', async () => {
    await atTurn(2);
    const played = await atTurn();
    await setStreak(played.a, 5, '2026-01-01');
    const off = await atTurn();
    await setStreakWarning(deps.db, off.a, false);
    const waiting = await atTurn();
    await setStreak(waiting.a, 0, '2025-12-31');
    await setStreak(waiting.b, 9, '2025-12-31'); // b wartet auf a
    events = [];
    expect(await warnStreaks(deps)).toBe(0);
  });

  it('warnt auch, wenn ein Schutztag den Tag retten würde', async () => {
    const { a } = await atTurn();
    await setStreak(a, 8, '2025-12-31', 1);
    expect(await warnStreaks(deps)).toBe(1);
  });

  it('weicht einer Erinnerung am selben Tag, die Frist-Erinnerungen kommen trotzdem', async () => {
    const { a } = await atTurn();
    // 24 Stunden ohne Zug: erst die Erinnerung, dann keine Warnung mehr.
    env.clock.advance(24 * HOUR);
    await setStreak(a, 5, '2026-01-01');
    await processInactivity(deps);
    expect(events.map((e) => e.kind)).toEqual(['reminder']);
    expect(await warnStreaks(deps)).toBe(0);
  });

  it('erspart nach der Warnung die Erinnerung „Lange nicht gesehen“, nicht die letzte Chance', async () => {
    const { a } = await atTurn();
    await deps.db.query('UPDATE accounts SET last_active_at = $2 WHERE id = $1', [a, new Date('2025-12-31T08:00:00Z')]);
    await deps.db.query('UPDATE games SET last_activity_at = $1', [new Date('2026-01-01T02:00:00Z')]);
    expect(await warnStreaks(deps)).toBe(1);
    expect(await remindIdlePlayers(deps)).toBe(0);
  });

  it('erinnert nicht „Lange nicht gesehen“ und warnt danach', async () => {
    const { a } = await atTurn();
    await deps.db.query('UPDATE accounts SET last_active_at = $2 WHERE id = $1', [a, new Date('2025-12-31T08:00:00Z')]);
    await deps.db.query('UPDATE games SET last_activity_at = $1', [new Date('2026-01-01T02:00:00Z')]);
    expect(await remindIdlePlayers(deps)).toBe(1);
    expect(await warnStreaks(deps)).toBe(0);
  });
});

describe('Längste Serie und Flamme', () => {
  it('merkt sich die längste Serie über einen Neubeginn hinaus', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await setStreak(a, 11, '2025-12-31');
    await playFriendGame(deps, a, b, [true, false]);
    expect(await getAccount(deps.db, a)).toMatchObject({ streakDays: 12, longestStreak: 12 });
    env.clock.advance(10 * 24 * HOUR);
    await playFriendGame(deps, a, b, [true, false]);
    expect(await getAccount(deps.db, a)).toMatchObject({ streakDays: 1, longestStreak: 12 });
  });

  it('zeigt die Flamme anderen ab 7 Tagen, überall, wo der Avatar erscheint', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    for (let i = 0; i < 3; i++) await playFriendGame(deps, a, b, [true, false]);
    await setStreak(a, 40, '2026-01-01');
    await setStreak(b, 6, '2026-01-01');
    await addFriend(deps, b, a);
    await addFriend(deps, a, b);
    expect((await listFriends(deps, b))[0]).toMatchObject({ id: a, flame: 40 });
    expect((await listFriends(deps, a))[0]).toMatchObject({ id: b, flame: 0 });
    const games = await listGames(deps, b);
    expect(games[0]!.opponent).toMatchObject({ flame: 40 });
    expect((await getGame(deps, games[0]!.id, b)).opponent).toMatchObject({ flame: 40 });
    expect((await getPlayerStats(deps.db, b, '2026-01-01')).mostLostAgainst[0]).toMatchObject({ flame: 40 });
    const board = await getLeaderboard(deps.db, 'elo', { viewerId: b, now: env.clock.now });
    expect(board.entries.find((e) => e.accountId === a)).toMatchObject({ flame: 40 });
    // Gerissen: keine Flamme.
    expect((await getPlayerStats(deps.db, b, '2026-01-05')).mostLostAgainst[0]).toMatchObject({ flame: 0 });
  });
});
