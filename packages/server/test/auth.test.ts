import { domainToASCII } from 'node:url';
import nodemailer from 'nodemailer';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  AuthError,
  changeNickname,
  cleanupInactiveGuests,
  createGuest,
  deleteSession,
  generateGuestNickname,
  getAccount,
  getSessionAccount,
  normalizeEmail,
  purgeExpiredLogins,
  redeemCode,
  redeemLink,
  requestLogin,
  validateNickname,
} from '../src/auth';
import { ACCOUNT_TRANSFERS } from '../src/auth/merge';
import { awardXp } from '../src/progression/xp';
import { getLeaderboard } from '../src/progression/leaderboard';
import { DAY, HOUR, MINUTE } from '../src/auth/config';
import { consume } from '../src/auth/rate-limit';
import { MIGRATIONS_DIR, createTestEnv, lastLogin, type TestEnv } from './helpers';

let env: TestEnv;
beforeEach(async () => {
  env = await createTestEnv();
});

const expectAuthError = async (promise: Promise<unknown>, code: string) => {
  await expect(promise).rejects.toMatchObject({ name: 'AuthError', code });
};

describe('Migrationen', () => {
  it('legen das Schema an und sind wiederholbar', async () => {
    const { rows } = await env.deps.db.query<{ n: number }>('SELECT count(*)::int AS n FROM schema_migrations');
    expect(rows[0]!.n).toBe((await import('node:fs')).readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).length);
    const { migrate } = await import('../src/db/migrate');
    
    expect(await migrate(env.deps.db, MIGRATIONS_DIR)).toEqual([]);
  });
});

describe('Spitznamen', () => {
  it('erzeugt Gastnamen wie Fuchs42', () => {
    expect(generateGuestNickname(() => 0)).toBe('Fuchs10');
    expect(generateGuestNickname()).toMatch(/^\p{L}+\d{2,3}$/u);
  });

  it('erzeugt Gastnamen in der Sprache des Clients', async () => {
    expect(generateGuestNickname(() => 0, 'en')).toBe('Fox10');
    env.deps.rng = () => 0;
    const { account } = await createGuest(env.deps, { ip: '7.0.0.1', language: 'en' });
    expect(account.nickname).toBe('Fox10');
  });

  it('erzeugt auch beim Registrieren ohne Gast einen Namen in der Sprache des Clients', async () => {
    env.deps.rng = () => 0;
    await requestLogin(env.deps, { email: 'en@example.com', ip: '7.0.0.2', language: 'en' });
    const { account } = await redeemLink(env.deps, { token: lastLogin(env.mailer).token, language: 'en' });
    expect(account.nickname).toBe('Fox10');
  });

  it('akzeptiert gültige Namen und bereinigt Leerzeichen', () => {
    expect(validateNickname('  Quiz   Meister ')).toBe('Quiz Meister');
    expect(validateNickname('Müller-Lüdenscheid')).toBe('Müller-Lüdenscheid');
  });

  it.each([
    ['ab', 'zu kurz'],
    ['x'.repeat(25), 'zu lang'],
    ['12345', 'ohne Buchstaben'],
    ['Hallo<script>', 'Sonderzeichen'],
    ['Admin', 'reserviert'],
    ['4dm1n_Chef', 'reserviert mit Leetspeak'],
    ['Du Hurensohn', 'Schimpfwort'],
    ['f.u.c.k', 'getarntes Schimpfwort'],
    ['Sch31ss3', 'Leetspeak-Schimpfwort'],
  ])('lehnt %s ab (%s)', (name) => {
    expect(() => validateNickname(name)).toThrow(AuthError);
  });

  it('erlaubt reservierte Namen für Admins', () => {
    expect(validateNickname('Admin', { allowReserved: true })).toBe('Admin');
  });
});

describe('E-Mail-Adressen', () => {
  it('werden normalisiert', () => {
    expect(normalizeEmail('  Max@Example.COM ')).toBe('max@example.com');
  });
  it.each(['', 'max', 'max@', '@example.com', 'max@example', 'a b@example.com'])('lehnt %j ab', (v) => {
    expect(() => normalizeEmail(v)).toThrow(AuthError);
  });
  // Jede dieser Schreibweisen käme bei v@example.com an, ergäbe aber ein eigenes Konto.
  it.each([
    'a,v@example.com',
    'a;v@example.com',
    'a:v@example.com',
    'g:v@example.com;',
    ',v@example.com',
    'v@example.com,',
    '<v@example.com>',
    'x<v@example.com',
    '"x"<v@example.com>',
    '"v"@example.com',
    '(1)v@example.com',
    'v(1)@example.com',
    'v@(1)example.com',
    'v@example.com(1)',
    'v@example.com.',
    '.v@example.com',
    'v.@example.com',
    'v..w@example.com',
    '\u200bv@example.com',
    '\u0011v@example.com',
    'v@exam\u00adple.com',
    'v@\uff45xample.com',
    'v@example\u3002com',
    'v@-example.com',
    'v@example..com',
    'v@w@example.com',
  ])('lehnt die Schreibweise %j ab', (v) => {
    expect(() => normalizeEmail(v)).toThrow(AuthError);
  });
  it.each([
    'max.muster+quiz@example.co.uk',
    "o'neil@example.com",
    'a_b-c!#$%&*/=?^`{|}~@example.com',
    '=?utf-8?q?x?=@example.com',
    'jörg@müller.de',
    'max@xn--mller-kva.de',
    'почта@пример.рф',
  ])('nimmt %j an und stellt genau dorthin zu', async (v) => {
    const email = normalizeEmail(v);
    expect(email).toBe(v);
    const transport = nodemailer.createTransport({ jsonTransport: true });
    const { envelope } = await transport.sendMail({ from: 'login@example.org', to: email, text: 't' });
    const [local, domain] = email.split('@') as [string, string];
    expect(envelope.to).toHaveLength(1);
    const [toLocal, toDomain] = envelope.to[0]!.split('@') as [string, string];
    expect(toLocal).toBe(local);
    expect(domainToASCII(toDomain)).toBe(domainToASCII(domain));
  });
});

describe('Gäste', () => {
  it('bekommen sofort Konto, Spitznamen und Sitzung', async () => {
    const { account, sessionToken } = await createGuest(env.deps, { ip: '1.1.1.1' });
    expect(account.isGuest).toBe(true);
    expect(account.email).toBeNull();
    expect(account.nickname).toMatch(/^\p{L}+\d{2,3}$/u);
    expect(account.elo).toBe(1000);
    const session = await getSessionAccount(env.deps.db, sessionToken, env.clock.now);
    expect(session?.id).toBe(account.id);
  });

  it('bekommen verschiedene Namen, auch bei vielen Konten', async () => {
    const names = new Set<string>();
    for (let i = 0; i < 40; i++) {
      names.add((await createGuest(env.deps, { ip: `10.0.0.${i}` })).account.nickname);
    }
    expect(names.size).toBe(40);
  });

  it('sind pro IP und Tag begrenzt', async () => {
    for (let i = 0; i < 20; i++) await createGuest(env.deps, { ip: '2.2.2.2' });
    await expectAuthError(createGuest(env.deps, { ip: '2.2.2.2' }), 'rate_limited');
    // Andere IP und späterer Tag gehen wieder.
    await createGuest(env.deps, { ip: '3.3.3.3' });
    env.clock.advance(DAY + MINUTE);
    await createGuest(env.deps, { ip: '2.2.2.2' });
  });

  it('können ihren Spitznamen ändern, aber nicht auf einen vergebenen', async () => {
    const a = (await createGuest(env.deps, { ip: '4.4.4.1' })).account;
    const b = (await createGuest(env.deps, { ip: '4.4.4.2' })).account;
    const renamed = await changeNickname(env.deps.db, a.id, 'Quizfuchs');
    expect(renamed.nickname).toBe('Quizfuchs');
    await expectAuthError(changeNickname(env.deps.db, b.id, 'quizfuchs'), 'nickname_taken');
    await expectAuthError(changeNickname(env.deps.db, b.id, 'Nazi123'), 'invalid_nickname');
  });
});

describe('Rate-Limit', () => {
  it('hält auch bei gleichzeitigen Anfragen', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => consume(env.deps.db, 'test:parallel', 3, HOUR, env.deps.now!())),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
  });
});

describe('Sitzungen', () => {
  it('laufen ab und lassen sich beenden', async () => {
    const { account, sessionToken } = await createGuest(env.deps, { ip: '5.5.5.5' });
    env.clock.advance(364 * DAY);
    expect((await getSessionAccount(env.deps.db, sessionToken, env.clock.now))?.id).toBe(account.id);
    env.clock.advance(2 * DAY);
    expect(await getSessionAccount(env.deps.db, sessionToken, env.clock.now)).toBeNull();

    const { sessionToken: second } = await createGuest(env.deps, { ip: '5.5.5.6' });
    await deleteSession(env.deps.db, second);
    expect(await getSessionAccount(env.deps.db, second, env.clock.now)).toBeNull();
  });

  it('speichern nur Hashes, keine Klartext-Token', async () => {
    const { sessionToken } = await createGuest(env.deps, { ip: '5.5.5.7' });
    const { rows } = await env.deps.db.query('SELECT token_hash FROM sessions');
    expect(rows.map((r) => r.token_hash)).not.toContain(sessionToken);
  });

  it('vermerken die letzte Aktivität höchstens einmal pro Stunde', async () => {
    const { account, sessionToken } = await createGuest(env.deps, { ip: '5.5.5.8' });
    const lastSeen = async () =>
      (await env.deps.db.query<{ t: Date }>('SELECT last_seen_at AS t FROM accounts WHERE id = $1', [account.id])).rows[0]!.t.getTime();
    const created = await lastSeen();

    env.clock.advance(30 * MINUTE);
    await getSessionAccount(env.deps.db, sessionToken, env.clock.now);
    expect(await lastSeen()).toBe(created);

    env.clock.advance(31 * MINUTE);
    await getSessionAccount(env.deps.db, sessionToken, env.clock.now);
    expect(await lastSeen()).toBe(env.clock.now.getTime());
  });

  it('zählen Abrufe im Hintergrund nicht als Aktivität des Spielers', async () => {
    const { account, sessionToken } = await createGuest(env.deps, { ip: '5.5.5.10' });
    const times = async () =>
      (await env.deps.db.query<{ seen: Date; active: Date }>(
        'SELECT last_seen_at AS seen, last_active_at AS active FROM accounts WHERE id = $1',
        [account.id],
      )).rows[0]!;
    const created = env.clock.now.getTime();

    env.clock.advance(61 * MINUTE);
    await getSessionAccount(env.deps.db, sessionToken, env.clock.now, { background: true });
    expect((await times()).seen.getTime()).toBe(env.clock.now.getTime());
    expect((await times()).active.getTime()).toBe(created);

    // Gleich danach öffnet der Spieler die App: zählt, auch wenn `last_seen_at` noch frisch ist.
    env.clock.advance(MINUTE);
    await getSessionAccount(env.deps.db, sessionToken, env.clock.now);
    expect((await times()).active.getTime()).toBe(env.clock.now.getTime());
  });

  it('werden nach Ablauf gelöscht, Login-Token einen Tag später', async () => {
    const { sessionToken } = await createGuest(env.deps, { ip: '5.5.5.9' });
    await requestLogin(env.deps, { email: 'weg@example.com', ip: '5.5.5.9' });
    const count = async (table: string) => (await env.deps.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0]!.n;
    const sessionsBefore = await count('sessions');
    expect(await purgeExpiredLogins(env.deps.db, env.clock.now)).toEqual({ sessions: 0, loginTokens: 0 });

    env.clock.advance(366 * DAY);
    expect(await purgeExpiredLogins(env.deps.db, env.clock.now)).toEqual({ sessions: sessionsBefore, loginTokens: 1 });
    expect(await getSessionAccount(env.deps.db, sessionToken, env.clock.now)).toBeNull();
    expect(await count('login_tokens')).toBe(0);
  });

  it('kennen keine erfundenen Token', async () => {
    expect(await getSessionAccount(env.deps.db, 'nope', env.clock.now)).toBeNull();
  });
});

describe('Magic Link', () => {
  it('schickt E-Mail mit Link und Code', async () => {
    await requestLogin(env.deps, { email: 'Max@Example.com', ip: '9.9.9.9' });
    expect(env.mailer.outbox).toHaveLength(1);
    const mail = env.mailer.outbox[0]!;
    expect(mail.to).toBe('max@example.com');
    expect(mail.text).toContain('https://quiz.example/login/verify?token=');
    expect(lastLogin(env.mailer).code).toMatch(/^\d{6}$/);
  });

  it('wartet nicht auf den Mailserver', async () => {
    let release!: () => void;
    const sent: string[] = [];
    const slow = {
      send: (m: { to: string }) =>
        new Promise<void>((resolve) => {
          release = () => (sent.push(m.to), resolve());
        }),
    };
    await requestLogin({ ...env.deps, mailer: slow }, { email: 'langsam@example.com', ip: '9.9.9.8' });
    expect(sent).toEqual([]);
    release();
    await Promise.resolve();
    expect(sent).toEqual(['langsam@example.com']);
  });

  it('meldet einen Fehler beim Senden, ohne die Anfrage scheitern zu lassen', async () => {
    const errors: [unknown, string][] = [];
    const broken = { send: () => Promise.reject(new Error('SMTP down')) };
    await requestLogin(
      { ...env.deps, mailer: broken, onMailError: (err, to) => errors.push([err, to]) },
      { email: 'kaputt@example.com', ip: '9.9.9.7' },
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(errors).toHaveLength(1);
    expect(errors[0]![1]).toBe('kaputt@example.com');
  });

  it('legt über den Link ein neues Konto an', async () => {
    await requestLogin(env.deps, { email: 'neu@example.com', ip: '9.9.9.9' });
    const { token } = lastLogin(env.mailer);
    const result = await redeemLink(env.deps, { token });
    expect(result.created).toBe(true);
    expect(result.account.email).toBe('neu@example.com');
    expect(result.account.isGuest).toBe(false);
    const session = await getSessionAccount(env.deps.db, result.sessionToken, env.clock.now);
    expect(session?.id).toBe(result.account.id);
  });

  it('meldet ein bestehendes Konto beim zweiten Login wieder an', async () => {
    await requestLogin(env.deps, { email: 'x@example.com', ip: '9.9.9.1' });
    const first = await redeemLink(env.deps, { token: lastLogin(env.mailer).token });
    await requestLogin(env.deps, { email: 'x@example.com', ip: '9.9.9.1' });
    const second = await redeemLink(env.deps, { token: lastLogin(env.mailer).token });
    expect(second.created).toBe(false);
    expect(second.account.id).toBe(first.account.id);
  });

  it('gilt nur einmal', async () => {
    await requestLogin(env.deps, { email: 'x@example.com', ip: '9.9.9.1' });
    const { token } = lastLogin(env.mailer);
    await redeemLink(env.deps, { token });
    await expectAuthError(redeemLink(env.deps, { token }), 'invalid_token');
  });

  it('läuft nach 15 Minuten ab', async () => {
    await requestLogin(env.deps, { email: 'x@example.com', ip: '9.9.9.1' });
    const { token } = lastLogin(env.mailer);
    env.clock.advance(15 * MINUTE + 1);
    await expectAuthError(redeemLink(env.deps, { token }), 'expired');
  });

  it('lässt nur den neuesten Link gelten', async () => {
    await requestLogin(env.deps, { email: 'x@example.com', ip: '9.9.9.1' });
    const old = lastLogin(env.mailer);
    await requestLogin(env.deps, { email: 'x@example.com', ip: '9.9.9.1' });
    const fresh = lastLogin(env.mailer);
    await expectAuthError(redeemLink(env.deps, { token: old.token }), 'invalid_token');
    await expectAuthError(redeemCode(env.deps, { email: 'x@example.com', code: old.code }), 'invalid_code');
    await redeemLink(env.deps, { token: fresh.token });
  });

  it('weist unbekannte Token ab', async () => {
    await expectAuthError(redeemLink(env.deps, { token: 'gibtsnicht' }), 'invalid_token');
  });

  it('speichert Link und Code nicht im Klartext', async () => {
    await requestLogin(env.deps, { email: 'x@example.com', ip: '9.9.9.1' });
    const { token, code } = lastLogin(env.mailer);
    const { rows } = await env.deps.db.query('SELECT link_hash, code_hash FROM login_tokens');
    const dump = JSON.stringify(rows);
    expect(dump).not.toContain(token);
    expect(dump).not.toContain(`"${code}"`);
  });

  it('verlangt eine gültige E-Mail-Adresse', async () => {
    await expectAuthError(requestLogin(env.deps, { email: 'kaputt', ip: '9.9.9.9' }), 'invalid_email');
    expect(env.mailer.outbox).toHaveLength(0);
  });

  it('begrenzt Anfragen pro E-Mail-Adresse (5 pro Stunde)', async () => {
    for (let i = 0; i < 5; i++) await requestLogin(env.deps, { email: 'opfer@example.com', ip: `7.7.7.${i}` });
    await expectAuthError(requestLogin(env.deps, { email: 'opfer@example.com', ip: '7.7.7.9' }), 'rate_limited');
    expect(env.mailer.outbox).toHaveLength(5);
    env.clock.advance(HOUR + MINUTE);
    await requestLogin(env.deps, { email: 'opfer@example.com', ip: '7.7.7.9' });
  });

  it('begrenzt Anfragen pro IP (20 pro Stunde)', async () => {
    for (let i = 0; i < 20; i++) await requestLogin(env.deps, { email: `u${i}@example.com`, ip: '8.8.8.8' });
    await expectAuthError(requestLogin(env.deps, { email: 'u99@example.com', ip: '8.8.8.8' }), 'rate_limited');
  });
});

describe('Code-Login (APK)', () => {
  it('meldet mit dem Code aus der E-Mail an', async () => {
    await requestLogin(env.deps, { email: 'app@example.com', ip: '1.2.3.4' });
    const { code } = lastLogin(env.mailer);
    const result = await redeemCode(env.deps, { email: 'APP@example.com', code: ` ${code.slice(0, 3)} ${code.slice(3)} ` });
    expect(result.account.email).toBe('app@example.com');
  });

  it('sperrt den Code nach fünf falschen Versuchen, auch für den richtigen Code', async () => {
    await requestLogin(env.deps, { email: 'app@example.com', ip: '1.2.3.4' });
    const { code } = lastLogin(env.mailer);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await expectAuthError(redeemCode(env.deps, { email: 'app@example.com', code: wrong }), 'invalid_code');
    }
    await expectAuthError(redeemCode(env.deps, { email: 'app@example.com', code }), 'invalid_code');
    // Ein neuer Code funktioniert wieder.
    await requestLogin(env.deps, { email: 'app@example.com', ip: '1.2.3.4' });
    await redeemCode(env.deps, { email: 'app@example.com', code: lastLogin(env.mailer).code });
  });

  it('läuft ab und lässt sich nicht wiederverwenden', async () => {
    await requestLogin(env.deps, { email: 'app@example.com', ip: '1.2.3.4' });
    const { code } = lastLogin(env.mailer);
    await redeemCode(env.deps, { email: 'app@example.com', code });
    await expectAuthError(redeemCode(env.deps, { email: 'app@example.com', code }), 'invalid_code');

    await requestLogin(env.deps, { email: 'app@example.com', ip: '1.2.3.4' });
    const late = lastLogin(env.mailer).code;
    env.clock.advance(16 * MINUTE);
    await expectAuthError(redeemCode(env.deps, { email: 'app@example.com', code: late }), 'expired');
  });

  it('weist Codes ohne Anforderung und falsche Formate ab', async () => {
    await expectAuthError(redeemCode(env.deps, { email: 'nie@example.com', code: '123456' }), 'invalid_code');
    await requestLogin(env.deps, { email: 'app@example.com', ip: '1.2.3.4' });
    await expectAuthError(redeemCode(env.deps, { email: 'app@example.com', code: 'abcdef' }), 'invalid_code');
  });

  it('funktioniert nicht mit dem Code einer anderen Adresse', async () => {
    await requestLogin(env.deps, { email: 'a@example.com', ip: '1.1.1.1' });
    const a = lastLogin(env.mailer).code;
    await requestLogin(env.deps, { email: 'b@example.com', ip: '1.1.1.2' });
    await expectAuthError(redeemCode(env.deps, { email: 'b@example.com', code: a }), 'invalid_code');
  });
});

describe('Gast sichern', () => {
  it('behält Konto, Namen und Fortschritt, wenn die Adresse neu ist', async () => {
    const { account: guest } = await createGuest(env.deps, { ip: '6.6.6.6' });
    await env.deps.db.query('UPDATE accounts SET xp = 120, games_played = 7, elo = 1042 WHERE id = $1', [guest.id]);

    await requestLogin(env.deps, { email: 'sicher@example.com', ip: '6.6.6.6', guestAccountId: guest.id });
    const result = await redeemLink(env.deps, { token: lastLogin(env.mailer).token, currentAccountId: guest.id });

    expect(result.created).toBe(true);
    expect(result.account.id).toBe(guest.id);
    expect(result.account.isGuest).toBe(false);
    expect(result.account.nickname).toBe(guest.nickname);
    expect(result.account).toMatchObject({ xp: 120, gamesPlayed: 7, elo: 1042 });
  });

  it('übernimmt den Fortschritt in ein bestehendes Konto und löscht den Gast', async () => {
    const db = env.deps.db;
    // Bestehendes Konto
    await requestLogin(env.deps, { email: 'alt@example.com', ip: '6.0.0.1' });
    const existing = (await redeemLink(env.deps, { token: lastLogin(env.mailer).token })).account;
    await db.query('UPDATE accounts SET xp = 100, games_played = 10 WHERE id = $1', [existing.id]);
    // Eine lange, aber längst gerissene Serie darf nicht wieder aufleben.
    await db.query("UPDATE accounts SET streak_days = 30, last_played_on = '2025-09-01', streak_shields = 2 WHERE id = $1", [existing.id]);

    // Gast mit Spielen, gesehenen Fragen und Meldungen
    const { account: guest } = await createGuest(env.deps, { ip: '6.0.0.2' });
    await db.query('UPDATE accounts SET xp = 40, games_played = 3 WHERE id = $1', [guest.id]);
    await db.query("UPDATE accounts SET streak_days = 5, last_played_on = '2026-01-01', streak_shields = 0 WHERE id = $1", [guest.id]);
    const { account: opponent } = await createGuest(env.deps, { ip: '6.0.0.3' });

    await db.query("INSERT INTO categories (id, name) VALUES ('geo', 'Geografie')");
    const q = await db.query<{ id: string }>(
      "INSERT INTO questions (category_id, status) VALUES ('geo', 'approved') RETURNING id",
    );
    const qid = q.rows[0]!.id;
    await db.query('INSERT INTO seen_questions (account_id, question_id) VALUES ($1, $2)', [guest.id, qid]);
    await db.query("INSERT INTO question_reports (question_id, reporter_id, reason, comment) VALUES ($1, $2, 'unclear', 'Was ist gemeint?')", [qid, guest.id]);
    await db.query('INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)', [guest.id, opponent.id]);
    const { account: buddy } = await createGuest(env.deps, { ip: '6.0.0.4' });
    await db.query('INSERT INTO friends (account_id, friend_id, created_at) VALUES ($1, $2, $3), ($2, $1, $3), ($1, $4, $3)', [
      guest.id,
      buddy.id,
      env.clock.now,
      existing.id,
    ]);

    const state = JSON.stringify({ players: [guest.id, opponent.id] });
    const game = await db.query<{ id: string }>(
      "INSERT INTO games (mode, status, player0_id, player1_id, state) VALUES ('friend', 'active', $1, $2, $3::jsonb) RETURNING id",
      [guest.id, opponent.id, state],
    );

    await requestLogin(env.deps, { email: 'alt@example.com', ip: '6.0.0.2', guestAccountId: guest.id });
    const result = await redeemLink(env.deps, { token: lastLogin(env.mailer).token, currentAccountId: guest.id });

    expect(result.mergedGuest).toBe(true);
    expect(result.created).toBe(false);
    expect(result.account.id).toBe(existing.id);
    expect(result.account).toMatchObject({ xp: 140, gamesPlayed: 13, streakDays: 5, streakShields: 0, lastPlayedOn: '2026-01-01' });
    expect(await getAccount(db, guest.id)).toBeNull();

    const moved = await db.query('SELECT player0_id, state FROM games WHERE id = $1', [game.rows[0]!.id]);
    expect(moved.rows[0]!.player0_id).toBe(existing.id);
    expect(moved.rows[0]!.state.players[0]).toBe(existing.id);
    expect(moved.rows[0]!.state.players[1]).toBe(opponent.id);

    const seen = await db.query('SELECT 1 FROM seen_questions WHERE account_id = $1', [existing.id]);
    expect(seen.rowCount).toBe(1);
    const reports = await db.query('SELECT comment FROM question_reports WHERE reporter_id = $1', [existing.id]);
    expect(reports.rows).toEqual([{ comment: 'Was ist gemeint?' }]);
    const blocks = await db.query('SELECT 1 FROM blocks WHERE blocker_id = $1 AND blocked_id = $2', [existing.id, opponent.id]);
    expect(blocks.rowCount).toBe(1);
    // Freunde in beide Richtungen; das Konto wird nicht sein eigener Freund.
    const friends = await db.query<{ account_id: string; friend_id: string }>('SELECT account_id, friend_id FROM friends ORDER BY 1, 2');
    expect(friends.rows).toEqual(
      expect.arrayContaining([
        { account_id: existing.id, friend_id: buddy.id },
        { account_id: buddy.id, friend_id: existing.id },
      ]),
    );
    expect(friends.rows).toHaveLength(2);
  });

  // Fehler: Die XP-Ereignisse des Gastes verschwanden mit ihm (ON DELETE CASCADE), nur die Summe
  // kam an. Die Wochenrangliste (Summe der Ereignisse) passte danach nicht mehr zum XP-Stand.
  it('übernimmt die XP-Ereignisse, damit die Wochenrangliste zum XP-Stand passt', async () => {
    const db = env.deps.db;
    await requestLogin(env.deps, { email: 'alt@example.com', ip: '6.3.0.1' });
    const existing = (await redeemLink(env.deps, { token: lastLogin(env.mailer).token })).account;
    const { account: guest } = await createGuest(env.deps, { ip: '6.3.0.2' });
    const now = env.clock.now;
    await awardXp(db, existing.id, 30, 'game', now);
    await awardXp(db, guest.id, 45, 'game', now);
    await db.query('UPDATE accounts SET games_played = 20 WHERE id = $1', [existing.id]);

    await requestLogin(env.deps, { email: 'alt@example.com', ip: '6.3.0.2', guestAccountId: guest.id });
    const merged = (await redeemLink(env.deps, { token: lastLogin(env.mailer).token, currentAccountId: guest.id })).account;

    expect(merged.xp).toBe(75);
    const board = await getLeaderboard(db, 'weekly', { viewerId: existing.id, now });
    expect(board.me?.value).toBe(75);
  });

  it('ordnet jeden Fremdschlüssel auf accounts genau einem Modul zu, das ihn beim Zusammenführen überträgt', async () => {
    const { rows } = await env.deps.db.query<{ col: string }>(
      `SELECT c.conrelid::regclass::text || '.' || a.attname AS col
         FROM pg_constraint c
         JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
        WHERE c.contype = 'f' AND c.confrelid = 'accounts'::regclass`,
    );
    const owned = ACCOUNT_TRANSFERS.flatMap((t) => t.columns);
    expect(new Set(owned).size, 'eine Spalte gehört zwei Modulen').toBe(owned.length);
    expect([...owned].sort(), 'neue Spalte mit Verweis auf accounts? In ihrem Modul übertragen (AccountTransfer)').toEqual(
      rows.map((r) => r.col).sort(),
    );
  });

  it('vermeidet eine Partie des Kontos gegen sich selbst beim Zusammenführen', async () => {
    const db = env.deps.db;
    await requestLogin(env.deps, { email: 'alt@example.com', ip: '6.1.0.1' });
    const existing = (await redeemLink(env.deps, { token: lastLogin(env.mailer).token })).account;
    const { account: guest } = await createGuest(env.deps, { ip: '6.1.0.2' });
    await db.query(
      "INSERT INTO games (mode, status, player0_id, player1_id, state) VALUES ('friend', 'finished', $1, $2, '{}'::jsonb)",
      [guest.id, existing.id],
    );

    await requestLogin(env.deps, { email: 'alt@example.com', ip: '6.1.0.2', guestAccountId: guest.id });
    await redeemLink(env.deps, { token: lastLogin(env.mailer).token, currentAccountId: guest.id });

    const { rows } = await db.query('SELECT player0_id, player1_id FROM games');
    expect(rows).toHaveLength(1);
    // Die Partie bleibt für das bestehende Konto sichtbar; der Gast ist nur noch „Gelöschter Spieler".
    expect(rows[0]).toEqual({ player0_id: null, player1_id: existing.id });
  });

  // Sonst bliebe eine Partie gegen einen gelöschten Spieler laufen, auf deren Züge man bis zum Verfall wartet.
  it('entfernt beim Zusammenführen laufende Partien zwischen Gast und Konto, in beiden Richtungen', async () => {
    const db = env.deps.db;
    await requestLogin(env.deps, { email: 'alt@example.com', ip: '6.1.1.1' });
    const existing = (await redeemLink(env.deps, { token: lastLogin(env.mailer).token })).account;
    const { account: guest } = await createGuest(env.deps, { ip: '6.1.1.2' });
    const { account: other } = await createGuest(env.deps, { ip: '6.1.1.3' });
    await db.query(
      `INSERT INTO games (mode, status, player0_id, player1_id, state)
       VALUES ('friend', 'active', $1, $2, '{}'::jsonb), ('friend', 'active', $2, $1, '{}'::jsonb),
              ('friend', 'active', $1, $3, '{}'::jsonb)`,
      [guest.id, existing.id, other.id],
    );

    await requestLogin(env.deps, { email: 'alt@example.com', ip: '6.1.1.2', guestAccountId: guest.id });
    await redeemLink(env.deps, { token: lastLogin(env.mailer).token, currentAccountId: guest.id });

    // Nur die Partie gegen den Dritten bleibt und gehört jetzt dem bestehenden Konto.
    const { rows } = await db.query('SELECT player0_id, player1_id FROM games');
    expect(rows).toEqual([{ player0_id: existing.id, player1_id: other.id }]);
  });

  it('sichert den Gast auch per Code, wenn er selbst einlöst', async () => {
    const { account: guest } = await createGuest(env.deps, { ip: '6.4.0.1' });
    await requestLogin(env.deps, { email: 'app-gast@example.com', ip: '6.4.0.1', guestAccountId: guest.id });
    const { code } = lastLogin(env.mailer);
    const result = await redeemCode(env.deps, { email: 'app-gast@example.com', code, currentAccountId: guest.id });
    expect(result.account).toMatchObject({ id: guest.id, isGuest: false, email: 'app-gast@example.com' });
  });

  // Lücke: Ein Angreifer forderte als Gast einen Link für eine fremde Adresse an. Klickte das Opfer,
  // bekam der Gast des Angreifers dessen Adresse, und die Gast-Sitzung des Angreifers galt weiter.
  it('hängt den Gast nicht an die Adresse, wenn eine andere Sitzung einlöst', async () => {
    const { account: attacker, sessionToken: attackerSession } = await createGuest(env.deps, { ip: '6.5.0.1' });
    await requestLogin(env.deps, { email: 'opfer@example.com', ip: '6.5.0.1', guestAccountId: attacker.id });
    const { token } = lastLogin(env.mailer);

    const victim = await redeemLink(env.deps, { token });

    expect(victim.account.id).not.toBe(attacker.id);
    expect(victim.created).toBe(true);
    expect(victim.mergedGuest).toBe(false);
    const stillGuest = await getSessionAccount(env.deps.db, attackerSession, env.clock.now);
    expect(stillGuest).toMatchObject({ id: attacker.id, isGuest: true, email: null });

    // Mit dem Code gilt dasselbe, auch wenn ein anderes Konto einlöst.
    const { account: other } = await createGuest(env.deps, { ip: '6.5.0.2' });
    await requestLogin(env.deps, { email: 'opfer2@example.com', ip: '6.5.0.1', guestAccountId: attacker.id });
    const second = await redeemCode(env.deps, {
      email: 'opfer2@example.com',
      code: lastLogin(env.mailer).code,
      currentAccountId: other.id,
    });
    expect(second.account.id).not.toBe(attacker.id);
    expect(second.account.id).not.toBe(other.id);
  });

  it('übernimmt keinen fremden Gast in ein bestehendes Konto', async () => {
    const db = env.deps.db;
    await requestLogin(env.deps, { email: 'bestand@example.com', ip: '6.6.0.1' });
    const existing = (await redeemLink(env.deps, { token: lastLogin(env.mailer).token })).account;
    const { account: attacker } = await createGuest(env.deps, { ip: '6.6.0.2' });
    await db.query('UPDATE accounts SET xp = 500 WHERE id = $1', [attacker.id]);

    await requestLogin(env.deps, { email: 'bestand@example.com', ip: '6.6.0.2', guestAccountId: attacker.id });
    const result = await redeemLink(env.deps, { token: lastLogin(env.mailer).token, currentAccountId: existing.id });

    expect(result.mergedGuest).toBe(false);
    expect(result.account).toMatchObject({ id: existing.id, xp: existing.xp });
    expect(await getAccount(db, attacker.id)).not.toBeNull();
  });

  it('ignoriert eine fremde oder nicht-Gast-ID als Merge-Ziel', async () => {
    await requestLogin(env.deps, { email: 'reg@example.com', ip: '6.2.0.1' });
    const registered = (await redeemLink(env.deps, { token: lastLogin(env.mailer).token })).account;

    // Jemand versucht, ein registriertes Konto als „Gast" zu übernehmen.
    await requestLogin(env.deps, { email: 'angreifer@example.com', ip: '6.2.0.2', guestAccountId: registered.id });
    const result = await redeemLink(env.deps, { token: lastLogin(env.mailer).token });
    expect(result.account.id).not.toBe(registered.id);
    expect(await getAccount(env.deps.db, registered.id)).not.toBeNull();
  });
});

describe('Aufräumen inaktiver Gäste', () => {
  it('löscht Gäste nach 30 Tagen, aber keine registrierten Konten, und erhält Partien', async () => {
    const db = env.deps.db;
    const { account: inactive } = await createGuest(env.deps, { ip: '3.0.0.1' });
    const { account: opponent } = await createGuest(env.deps, { ip: '3.0.0.2' });
    await requestLogin(env.deps, { email: 'dauer@example.com', ip: '3.0.0.3' });
    const registered = (await redeemLink(env.deps, { token: lastLogin(env.mailer).token })).account;
    await db.query(
      "INSERT INTO games (mode, status, player0_id, player1_id, state) VALUES ('random', 'forfeited', $1, $2, '{}'::jsonb)",
      [inactive.id, opponent.id],
    );

    env.clock.advance(29 * DAY);
    // Der Gegner ist aktiv, der andere Gast nicht.
    await db.query('UPDATE accounts SET last_seen_at = $2 WHERE id = $1', [opponent.id, env.clock.now]);
    expect(await cleanupInactiveGuests(env.deps)).toBe(0);

    env.clock.advance(2 * DAY);
    expect(await cleanupInactiveGuests(env.deps)).toBe(1);
    expect(await getAccount(db, inactive.id)).toBeNull();
    expect(await getAccount(db, opponent.id)).not.toBeNull();
    expect(await getAccount(db, registered.id)).not.toBeNull();

    const games = await db.query('SELECT player0_id, player1_id FROM games');
    expect(games.rows[0]).toEqual({ player0_id: null, player1_id: opponent.id });
  });
});
