import { beforeEach, describe, expect, it } from 'vitest';
import {
  chooseCategory,
  createFriendGame,
  forfeitGame,
  getGame,
  joinFriendGame,
  processInactivity,
  startQuestion,
  submitAnswer,
  type GameDeps,
} from '../src/games';
import { decideContribution, proposeCorrection, submitQuestion, type QuestionDeps } from '../src/questions';
import { createLeaderboards, getLeaderboard } from '../src/progression';
import { getAccount } from '../src/auth';
import { createTestEnv, makeAccount, makeUser, playFriendGame, playOut, seedQuestions, type TestEnv } from './helpers';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let env: TestEnv;
let deps: GameDeps;
let qdeps: QuestionDeps;

beforeEach(async () => {
  env = await createTestEnv();
  deps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
  qdeps = { db: env.deps.db, now: env.deps.now };
  await seedQuestions(deps.db);
});

const xp = async (id: string) => (await deps.db.query('SELECT xp FROM accounts WHERE id = $1', [id])).rows[0]!.xp as number;
const streak = async (id: string) => (await getAccount(deps.db, id))!;

describe('XP und Serie nach Partien', () => {
  it('belohnt Sieg (30) und Niederlage (10) plus Tagesbonus der Serie', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await playFriendGame(deps, a, b, [true, false]);
    // Serie 1 → Bonus 2
    expect(await xp(a)).toBe(32);
    expect(await xp(b)).toBe(12);
    expect(await streak(a)).toMatchObject({ streakDays: 1, lastPlayedOn: '2026-01-01' });
  });

  it('gibt nur einmal pro Tag den Serienbonus', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await playFriendGame(deps, a, b, [true, true]);
    expect(await xp(a)).toBe(22); // Remis 20 + 2
    await playFriendGame(deps, a, b, [true, true]);
    expect(await xp(a)).toBe(42); // + 20, kein zweiter Bonus
    expect((await streak(a)).streakDays).toBe(1);
  });

  it('zählt die Serie am Folgetag hoch und setzt sie nach einer Lücke zurück', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await playFriendGame(deps, a, b, [true, false]);
    env.clock.advance(DAY);
    await playFriendGame(deps, a, b, [true, false]);
    expect((await streak(a)).streakDays).toBe(2);
    expect(await xp(a)).toBe(32 + 30 + 4);
    env.clock.advance(3 * DAY);
    await playFriendGame(deps, a, b, [true, false]);
    expect((await streak(a)).streakDays).toBe(1);
  });

  it('rechnet Tage in der Zeitzone Berlin', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    // 23:30 UTC ist in Berlin schon der nächste Tag.
    env.clock.now = new Date('2026-03-10T23:30:00Z');
    await playFriendGame(deps, a, b, [true, false]);
    expect((await streak(a)).lastPlayedOn).toBe('2026-03-11');
  });

  it('belohnt Aufgabe nur für den Verbleibenden und lässt dessen Serie gelten', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const { inviteCode } = await createFriendGame(deps, a);
    const { gameId } = await joinFriendGame(deps, inviteCode, b);
    await forfeitGame(deps, gameId, b);
    expect(await xp(a)).toBe(20);
    expect(await xp(b)).toBe(0);
    // Keiner hat eine Antwort gewählt: Eine Partie zu beenden, zählt nicht für die Serie.
    expect((await streak(a)).streakDays).toBe(0);
    expect((await streak(b)).streakDays).toBe(0);
  });

  it('behandelt Verfall wie Aufgabe', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    // b lädt ein, a nimmt an und ist zuerst dran.
    const { inviteCode } = await createFriendGame(deps, b);
    const { gameId } = await joinFriendGame(deps, inviteCode, a);
    // Runde 1 beide, Runde 2 beginnt b: Danach ist wieder a am Zug.
    await playOut(deps, gameId, [a, b], [true, true], 11);
    env.clock.advance(73 * HOUR);
    await processInactivity(deps);
    // a war am Zug und ist verfallen: b gewinnt. a behält nur den Serien-Bonus der eigenen Antworten.
    expect(await xp(a)).toBe(2);
    expect(await xp(b)).toBe(22);
  });

  it('hält jede Vergabe als Ereignis fest', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await playFriendGame(deps, a, b, [true, false]);
    const { rows } = await deps.db.query('SELECT reason, amount FROM xp_events WHERE account_id = $1 ORDER BY id', [a]);
    expect(rows).toEqual([{ reason: 'streak', amount: 2 }, { reason: 'game', amount: 30 }]);
  });
});

describe('Serie zählt ab der ersten selbst gewählten Antwort', () => {
  /** Öffnet eine Partie, in der `a` eine Kategorie gewählt hat und die erste Frage offen ist. */
  async function openQuestionFor(a: string, b: string): Promise<string> {
    const { inviteCode } = await createFriendGame(deps, b);
    const { gameId } = await joinFriendGame(deps, inviteCode, a);
    const game = await getGame(deps, gameId, a);
    await chooseCategory(deps, gameId, a, game.view!.rounds[0]!.categoryChoices[0]!);
    await startQuestion(deps, gameId, a);
    return gameId;
  }

  it('zählt den Tag und gibt den Bonus, bevor die Partie endet', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const gameId = await openQuestionFor(a, b);
    await submitAnswer(deps, gameId, a, 0);
    expect(await streak(a)).toMatchObject({ streakDays: 1, lastPlayedOn: '2026-01-01', streakShields: 0 });
    expect(await xp(a)).toBe(2);
    expect((await streak(b)).streakDays).toBe(0);

    await startQuestion(deps, gameId, a);
    await submitAnswer(deps, gameId, a, 1);
    expect(await xp(a)).toBe(2);
  });

  it('zählt weder eine ausgelassene noch eine zu späte Antwort', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const gameId = await openQuestionFor(a, b);
    await submitAnswer(deps, gameId, a, null);
    await startQuestion(deps, gameId, a);
    env.clock.advance(60_000);
    await submitAnswer(deps, gameId, a, 0);
    expect((await streak(a)).streakDays).toBe(0);
    expect(await xp(a)).toBe(0);
  });

  it('verdient einen Schutztag und löst ihn für einen verpassten Tag ein', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await deps.db.query("UPDATE accounts SET streak_days = 6, last_played_on = '2025-12-31' WHERE id = $1", [a]);
    const gameId = await openQuestionFor(a, b);
    await submitAnswer(deps, gameId, a, 0);
    expect(await streak(a)).toMatchObject({ streakDays: 7, streakShields: 1 });

    env.clock.advance(2 * DAY);
    await startQuestion(deps, gameId, a);
    await submitAnswer(deps, gameId, a, 0);
    expect(await streak(a)).toMatchObject({ streakDays: 8, streakShields: 0, lastPlayedOn: '2026-01-03' });
  });
});

describe('XP für Beiträge', () => {
  it('vergibt 50 XP für eine Frage und 20 XP für eine Korrektur', async () => {
    const author = await makeUser(deps.db, 'author');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const q = await submitQuestion(qdeps, author, 'sport', {
      text: 'Wie viele Spieler hat eine Fußballmannschaft?',
      answers: ['9', '10', '11', '12'],
      correctIndex: 2,
    });
    await decideContribution(qdeps, reviewer, q.contributionId, 'accept');
    expect(await xp(author)).toBe(50);

    const qid = (await deps.db.query("SELECT id FROM questions WHERE category_id = 'geografie' LIMIT 1")).rows[0]!.id;
    const c = await proposeCorrection(qdeps, author, qid, { text: 'Welche Stadt ist die Hauptstadt von Norwegen?', answers: ['Oslo', 'Bergen', 'Trondheim', 'Stavanger'], correctIndex: 0 });
    await decideContribution(qdeps, reviewer, c.contributionId, 'accept');
    expect(await xp(author)).toBe(70);
  });

  it('belohnt abgelehnte Beiträge nicht', async () => {
    const author = await makeUser(deps.db, 'author');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const q = await submitQuestion(qdeps, author, 'sport', {
      text: 'Wie viele Spieler hat eine Fußballmannschaft?',
      answers: ['9', '10', '11', '12'],
      correctIndex: 2,
    });
    await decideContribution(qdeps, reviewer, q.contributionId, 'reject');
    expect(await xp(author)).toBe(0);
  });
});

describe('Ranglisten', () => {
  /** Legt einen Spieler mit Partienzahl und XP-Ereignis an. */
  async function player(nick: string, opts: { games?: number; xp?: number; guest?: boolean; elo?: number; at?: Date } = {}) {
    const id = await makeAccount(deps.db, { nickname: nick, guest: opts.guest, elo: opts.elo });
    await deps.db.query('UPDATE accounts SET games_played = $2 WHERE id = $1', [id, opts.games ?? 12]);
    if (opts.xp) {
      await deps.db.query("INSERT INTO xp_events (account_id, amount, reason, created_at) VALUES ($1, $2, 'game', $3)", [id, opts.xp, opts.at ?? env.clock.now]);
    }
    return id;
  }

  it('sortiert die Wochenliste nach XP, mit Plätzen und Gleichständen', async () => {
    await player('Erste', { xp: 300 });
    await player('Zweite', { xp: 200 });
    await player('ZweiteB', { xp: 200 });
    await player('Letzte', { xp: 10 });
    const board = await getLeaderboard(deps.db, 'weekly', { now: env.clock.now });
    expect(board.entries.map((e) => [e.rank, e.nickname, e.value])).toEqual([
      [1, 'Erste', 300],
      [2, 'Zweite', 200],
      [2, 'ZweiteB', 200],
      [4, 'Letzte', 10],
    ]);
  });

  it('verwendet die Reihenfolge eine Weile wieder und zeigt jedem Betrachter seinen Platz', async () => {
    const boards = createLeaderboards({ db: deps.db, now: () => env.clock.now, ttlMs: 30_000 });
    const first = await player('Erste', { xp: 300 });
    const second = await player('Zweite', { xp: 200 });
    expect((await boards.get('weekly', { viewerId: second })).me).toMatchObject({ rank: 2, isMe: true });
    expect((await boards.get('weekly', { viewerId: first })).me).toMatchObject({ rank: 1, isMe: true });

    // Neue XP erscheinen erst nach Ablauf des Caches.
    await deps.db.query("INSERT INTO xp_events (account_id, amount, reason, created_at) VALUES ($1, 500, 'game', $2)", [second, env.clock.now]);
    env.clock.advance(29_000);
    expect((await boards.get('weekly')).entries.map((e) => e.nickname)).toEqual(['Erste', 'Zweite']);
    env.clock.advance(1_000);
    expect((await boards.get('weekly')).entries.map((e) => e.nickname)).toEqual(['Zweite', 'Erste']);
  });

  it('liefert gecacht dasselbe wie ungecacht', async () => {
    const ids = [];
    for (let i = 0; i < 8; i++) ids.push(await player(`Spieler${i}`,{ xp: 10 * (i % 3) + 5, elo: 1000 + i }));
    const boards = createLeaderboards({ db: deps.db, now: () => env.clock.now });
    for (const kind of ['weekly', 'elo', 'authors'] as const) {
      for (const viewerId of [null, ids[0]!, ids[5]!]) {
        const view = { viewerId, limit: 3 };
        expect(await boards.get(kind, view)).toEqual(await getLeaderboard(deps.db, kind, { ...view, now: env.clock.now }));
      }
    }
  });

  it('zeigt erst ab 3 Partien und nur Spieler mit XP in der Woche', async () => {
    await player('Neuling', { games: 2, xp: 500 });
    await player('Faul', { games: 50, xp: 0 });
    await player('Aktiv', { games: 3, xp: 5 });
    const board = await getLeaderboard(deps.db, 'weekly', { now: env.clock.now });
    expect(board.entries.map((e) => e.nickname)).toEqual(['Aktiv']);
    expect(board.minGames).toBe(3);
  });

  it('setzt die Wochenliste montags um 0 Uhr (Berlin) zurück', async () => {
    // Mittwoch, 11. März 2026
    env.clock.now = new Date('2026-03-11T12:00:00Z');
    await player('Alt', { xp: 100, at: new Date('2026-03-08T22:30:00Z') }); // Sonntag 23:30 Berlin: Vorwoche
    await player('Neu', { xp: 50, at: new Date('2026-03-08T23:30:00Z') }); // Montag 00:30 Berlin: diese Woche
    const board = await getLeaderboard(deps.db, 'weekly', { now: env.clock.now });
    expect(board.entries.map((e) => e.nickname)).toEqual(['Neu']);
    expect(board.since?.toISOString()).toBe('2026-03-08T23:00:00.000Z');
    // Eine Woche später ist 'Neu' aus der Liste.
    const later = await getLeaderboard(deps.db, 'weekly', { now: new Date('2026-03-18T12:00:00Z') });
    expect(later.entries).toEqual([]);
  });

  it('kennzeichnet Gäste und filtert sie auf Wunsch aus', async () => {
    await player('Gast', { xp: 100, guest: true });
    await player('Konto', { xp: 50 });
    const all = await getLeaderboard(deps.db, 'weekly', { now: env.clock.now });
    expect(all.entries.map((e) => [e.nickname, e.isGuest])).toEqual([['Gast', true], ['Konto', false]]);
    const secured = await getLeaderboard(deps.db, 'weekly', { now: env.clock.now, securedOnly: true });
    expect(secured.entries.map((e) => e.nickname)).toEqual(['Konto']);
    // Gäste gehen aus der Wertung, die Plätze rücken auf.
    expect(secured.entries[0]!.rank).toBe(1);
  });

  it('nennt Gesamtzahl und die Nachbarn des Spielers, auch außerhalb der Top-Liste', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) ids.push(await player(`Spieler${i}`, { elo: 2000 - i * 10 }));
    const mid = await getLeaderboard(deps.db, 'elo', { viewerId: ids[6], limit: 3 });
    expect(mid.total).toBe(12);
    expect(mid.me?.rank).toBe(7);
    expect(mid.around.map((e) => e.nickname)).toEqual(["Spieler4", "Spieler5", "Spieler6", "Spieler7", "Spieler8"]);
    expect(mid.entries.map((e) => e.nickname)).toEqual(['Spieler0', 'Spieler1', 'Spieler2']);
    const top = await getLeaderboard(deps.db, 'elo', { viewerId: ids[0] });
    expect(top.around.map((e) => e.nickname)).toEqual(['Spieler0', 'Spieler1', 'Spieler2']);
    const last = await getLeaderboard(deps.db, 'elo', { viewerId: ids[11] });
    expect(last.around.map((e) => e.rank)).toEqual([10, 11, 12]);
    const outsider = await getLeaderboard(deps.db, 'elo', { viewerId: await player('Neuling', { games: 2 }), limit: 1 });
    expect(outsider.me).toBeNull();
    expect(outsider.around).toEqual([]);
    expect(outsider.total).toBe(12);
  });

  it('ordnet die Gesamtliste nach Elo', async () => {
    await player('Stark', { elo: 1300 });
    await player('Mittel', { elo: 1100 });
    await player('Schwach', { elo: 900 });
    await player('Neuling', { elo: 2000, games: 2 });
    const board = await getLeaderboard(deps.db, 'elo');
    expect(board.entries.map((e) => [e.nickname, e.value])).toEqual([['Stark', 1300], ['Mittel', 1100], ['Schwach', 900]]);
  });

  it('listet die besten Autoren nach angenommenen Beiträgen, ohne Gäste', async () => {
    const a = await player('Fleißig');
    const b = await player('Gelegentlich');
    await player('Keiner');
    const g = await player('GastMitBeitrag', { guest: true });
    await deps.db.query('UPDATE accounts SET accepted_contributions = $2 WHERE id = $1', [a, 12]);
    await deps.db.query('UPDATE accounts SET accepted_contributions = $2 WHERE id = $1', [b, 3]);
    await deps.db.query('UPDATE accounts SET accepted_contributions = 5 WHERE id = $1', [g]);
    const board = await getLeaderboard(deps.db, 'authors');
    expect(board.entries.map((e) => [e.nickname, e.value])).toEqual([['Fleißig', 12], ['Gelegentlich', 3]]);
  });

  it('zeigt dem Betrachter den eigenen Platz auch außerhalb der Top-Liste', async () => {
    for (let i = 0; i < 5; i++) await player(`Top${i}`, { xp: 1000 - i });
    const me = await player('Ich', { xp: 1 });
    const board = await getLeaderboard(deps.db, 'weekly', { now: env.clock.now, limit: 3, viewerId: me });
    expect(board.entries).toHaveLength(3);
    expect(board.entries.some((e) => e.isMe)).toBe(false);
    expect(board.me).toMatchObject({ nickname: 'Ich', rank: 6, value: 1, isMe: true });
  });

  it('liefert für nicht qualifizierte Betrachter keinen eigenen Platz', async () => {
    await player('Top', { xp: 10 });
    const rookie = await player('Neuling', { games: 2, xp: 99 });
    const board = await getLeaderboard(deps.db, 'weekly', { now: env.clock.now, viewerId: rookie });
    expect(board.me).toBeNull();
  });
});
