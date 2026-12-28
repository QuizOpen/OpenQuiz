import { beforeEach, describe, expect, it } from 'vitest';
import { adminDeleteAccount, createGuest, createSession, deleteAccount, getAccount, getSessionAccount, redeemLink, requestLogin } from '../src';
import { createFriendGame, getGame, joinFriendGame, listGames } from '../src/games';
import { HOUR } from '../src/auth/config';
import { createTestEnv, lastLogin, makeAccount, makeUser, playFriendGame, seedQuestions, type TestEnv } from './helpers';

let env: TestEnv;
beforeEach(async () => {
  env = await createTestEnv();
  await seedQuestions(env.deps.db);
});

const db = () => env.deps.db;
const count = async (sql: string, params: unknown[] = []) => (await db().query<{ n: number }>(sql, params)).rows[0]!.n;

describe('Konto löschen', () => {
  it('löscht das Konto samt Sitzung, Geräten, Freunden und Einladungslink', async () => {
    const a = await makeAccount(db());
    const friend = await makeAccount(db());
    await db().query('INSERT INTO friends (account_id, friend_id, created_at) VALUES ($1, $2, $3), ($2, $1, $3)', [a, friend, env.clock.now]);
    await db().query('INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)', [friend, a]);
    await db().query("INSERT INTO push_subscriptions (account_id, channel, endpoint) VALUES ($1, 'fcm', 'token')", [a]);
    await db().query('INSERT INTO invite_links (code, account_id, language, created_at) VALUES ($1, $2, $3, $4)', ['abc', a, 'de', env.clock.now]);
    const sessionToken = await createSession(db(), a, env.clock.now, 90);

    await deleteAccount(env.services, a);

    expect(await getAccount(db(), a)).toBeNull();
    expect(await getSessionAccount(db(), sessionToken, env.clock.now)).toBeNull();
    const left = (sql: string) => count(`SELECT count(*)::int AS n FROM ${sql}`, [a]);
    expect(await left('friends WHERE account_id = $1 OR friend_id = $1')).toBe(0);
    expect(await left('blocks WHERE blocker_id = $1 OR blocked_id = $1')).toBe(0);
    expect(await left('push_subscriptions WHERE account_id = $1')).toBe(0);
    expect(await left('invite_links WHERE account_id = $1')).toBe(0);
    expect(await left('sessions WHERE account_id = $1')).toBe(0);
    expect(await getAccount(db(), friend)).not.toBeNull();
  });

  it('löscht auch ein Altkonto, dessen Adresse heute nicht mehr gültig ist', async () => {
    const a = await makeAccount(db());
    await db().query("UPDATE accounts SET email = 'a,v@example.com' WHERE id = $1", [a]);
    await db().query("INSERT INTO rate_limit_events (key, created_at) VALUES ('login:email:a,v@example.com', $1)", [env.clock.now]);

    await deleteAccount(env.services, a);

    expect(await getAccount(db(), a)).toBeNull();
    expect(await count("SELECT count(*)::int AS n FROM rate_limit_events WHERE key = 'login:email:a,v@example.com'")).toBe(0);
  });

  it('löscht auch ein Gastkonto', async () => {
    const { account } = await createGuest(env.deps, { ip: '9.0.0.2' });
    await deleteAccount(env.services, account.id);
    expect(await getAccount(db(), account.id)).toBeNull();
  });

  it('lässt beendete Partien für den Gegner stehen, mit „gelöschtem“ Spieler', async () => {
    const a = await makeAccount(db());
    const b = await makeAccount(db());
    const gameId = await playFriendGame(env.services.games, a, b, [true, false]);

    await deleteAccount(env.services, a);

    const game = await getGame(env.services.games, gameId, b);
    expect(game.status).toBe('finished');
    expect(game.opponent).toBeNull();
    expect((await listGames(env.services.games, b)).map((g) => g.id)).toContain(gameId);
  });

  it('gibt laufende Partien auf: der Gegner gewinnt sofort', async () => {
    const a = await makeAccount(db());
    const b = await makeAccount(db());
    const events: { accountId: string; kind: string }[] = [];
    const services = { ...env.services, games: { ...env.services.games, notifier: { notify: async (e: (typeof events)[number]) => void events.push(e) } } };
    const { inviteCode } = await createFriendGame(services.games, b);
    const { gameId } = await joinFriendGame(services.games, inviteCode, a);
    events.length = 0;

    await deleteAccount(services, a);

    const { rows } = await db().query('SELECT status, winner FROM games WHERE id = $1', [gameId]);
    expect(rows[0]).toEqual({ status: 'forfeited', winner: '1' });
    // Der Gegner erfährt vom Ende der Partie.
    expect(events).toContainEqual(expect.objectContaining({ accountId: b, kind: 'game_finished' }));
  });

  it('zieht wartende Einladungen zurück, sodass niemand mehr beitreten kann', async () => {
    const a = await makeAccount(db());
    const b = await makeAccount(db());
    const { inviteCode } = await createFriendGame(env.services.games, a);

    await deleteAccount(env.services, a);

    expect(await count("SELECT count(*)::int AS n FROM games WHERE status = 'waiting'")).toBe(0);
    await expect(joinFriendGame(env.services.games, inviteCode, b)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('entfernt offene Beiträge, behält aber angenommene Fragen ohne Bezug zum Konto', async () => {
    const author = await makeUser(db(), 'author');
    const mk = async (status: string, contribution: string) => {
      const q = await db().query<{ id: string }>(
        "INSERT INTO questions (category_id, status, language, created_by) VALUES ('geografie', $1, 'de', $2) RETURNING id",
        [status, author],
      );
      const id = q.rows[0]!.id;
      await db().query(
        "INSERT INTO question_versions (question_id, version, text, answers, correct_index, authored_by) VALUES ($1, 1, $2, $3, 0, $4)",
        [id, `Frage ${contribution}?`, ['A', 'B', 'C', 'D'], author],
      );
      await db().query("INSERT INTO contributions (kind, question_id, version, author_id, status) VALUES ('new_question', $1, 1, $2, $3)", [
        id,
        author,
        contribution,
      ]);
      return id;
    };
    const open = await mk('pending', 'pending');
    const accepted = await mk('approved', 'accepted');
    // Offene Korrektur zu einer fremden, freigegebenen Frage
    const other = (await db().query<{ id: string }>("SELECT id FROM questions WHERE status = 'approved' AND created_by IS NULL LIMIT 1")).rows[0]!.id;
    await db().query(
      "INSERT INTO question_versions (question_id, version, text, answers, correct_index, authored_by) VALUES ($1, 2, 'Korrigiert?', $2, 1, $3)",
      [other, ['A', 'B', 'C', 'D'], author],
    );
    await db().query("INSERT INTO contributions (kind, question_id, version, author_id, status) VALUES ('correction', $1, 2, $2, 'pending')", [other, author]);

    await deleteAccount(env.services, author);

    expect(await count('SELECT count(*)::int AS n FROM questions WHERE id = $1', [open])).toBe(0);
    expect(await count('SELECT count(*)::int AS n FROM question_versions WHERE question_id = $1 AND version = 2', [other])).toBe(0);
    expect(await count('SELECT count(*)::int AS n FROM questions WHERE id = $1 AND created_by IS NULL', [accepted])).toBe(1);
    expect(await count('SELECT count(*)::int AS n FROM question_versions WHERE question_id = $1 AND authored_by IS NULL', [accepted])).toBe(1);
  });

  it('löscht Login-Links und Zähler zur E-Mail-Adresse', async () => {
    await requestLogin(env.deps, { email: 'weg@example.com', ip: '9.0.0.3' });
    const account = (await redeemLink(env.deps, { token: lastLogin(env.mailer).token })).account;
    await requestLogin(env.deps, { email: 'weg@example.com', ip: '9.0.0.3' });
    expect(await count("SELECT count(*)::int AS n FROM login_tokens WHERE email = 'weg@example.com'")).toBe(2);
    expect(await count("SELECT count(*)::int AS n FROM rate_limit_events WHERE key = 'login:email:weg@example.com'")).toBe(2);

    await deleteAccount(env.services, account.id);

    expect(await count("SELECT count(*)::int AS n FROM login_tokens WHERE email = 'weg@example.com'")).toBe(0);
    expect(await count("SELECT count(*)::int AS n FROM rate_limit_events WHERE key LIKE 'login:email:%'")).toBe(0);
    expect(await count("SELECT count(*)::int AS n FROM accounts WHERE email = 'weg@example.com'")).toBe(0);
    // Die Adresse ist wieder frei: eine neue Anmeldung legt ein neues, leeres Konto an.
    env.clock.advance(2 * HOUR);
    await requestLogin(env.deps, { email: 'weg@example.com', ip: '9.0.0.3' });
    const again = (await redeemLink(env.deps, { token: lastLogin(env.mailer).token })).account;
    expect(again.id).not.toBe(account.id);
  });

  it('verweigert dem letzten Admin das Löschen, anderen Admins nicht', async () => {
    const first = await makeUser(db(), 'admin');
    await expect(deleteAccount(env.services, first)).rejects.toMatchObject({ name: 'AuthError', code: 'invalid_state' });
    expect(await getAccount(db(), first)).not.toBeNull();

    const second = await makeUser(db(), 'admin');
    await deleteAccount(env.services, first);
    expect(await getAccount(db(), first)).toBeNull();
    await expect(deleteAccount(env.services, second)).rejects.toMatchObject({ code: 'invalid_state' });
  });

  it('meldet ein unbekanntes oder schon gelöschtes Konto als nicht angemeldet', async () => {
    const a = await makeAccount(db());
    await deleteAccount(env.services, a);
    await expect(deleteAccount(env.services, a)).rejects.toMatchObject({ name: 'AuthError', code: 'unauthenticated' });
  });
});

describe('Konto durch einen Admin löschen', () => {
  it('löscht Gäste, Spieler und andere Admins', async () => {
    const admin = await makeUser(db(), 'admin');
    const targets = [await makeAccount(db(), { guest: true }), await makeUser(db()), await makeUser(db(), 'admin')];
    for (const id of targets) {
      await adminDeleteAccount(env.services, admin, id);
      expect(await getAccount(db(), id)).toBeNull();
    }
  });

  it('ist Admins vorbehalten und nimmt weder das eigene noch ein unbekanntes Konto', async () => {
    const admin = await makeUser(db(), 'admin');
    await makeUser(db(), 'admin');
    const reviewer = await makeUser(db(), 'reviewer');
    const player = await makeUser(db());

    await expect(adminDeleteAccount(env.services, reviewer, player)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(adminDeleteAccount(env.services, admin, admin)).rejects.toMatchObject({ code: 'invalid_state' });
    await expect(adminDeleteAccount(env.services, admin, '00000000-0000-0000-0000-000000000000')).rejects.toMatchObject({ code: 'not_found' });
    expect(await getAccount(db(), player)).not.toBeNull();
    expect(await getAccount(db(), admin)).not.toBeNull();
  });
});
