import { beforeEach, describe, expect, it } from 'vitest';
import type { Hono } from 'hono';
import { createApp } from '../src/app';
import { createTestEnv, lastLogin, seedQuestions, type TestEnv } from '../../../packages/server/test/helpers';

let env: TestEnv;
let app: Hono<any>;

beforeEach(async () => {
  env = await createTestEnv();
  await seedQuestions(env.deps.db);
  app = createApp({
    auth: env.deps,
    games: { db: env.deps.db, now: env.deps.now, rng: env.deps.rng },
    corsOrigins: ['https://app.example'],
    trustProxy: true,
    cookieSecure: false,
  });
});

let ipCounter = 0;
interface CallOptions {
  body?: unknown;
  token?: string;
  cookie?: string;
  ip?: string;
  headers?: Record<string, string>;
}

async function call(method: string, path: string, opts: CallOptions = {}) {
  const headers: Record<string, string> = {
    'x-forwarded-for': opts.ip ?? `10.0.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`,
    ...opts.headers,
  };
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.cookie) headers.cookie = opts.cookie;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
}

async function newGuest(nick?: string) {
  const res = await call('POST', '/api/guest');
  expect(res.status).toBe(201);
  const token = res.body.sessionToken as string;
  if (nick) {
    const renamed = await call('PATCH', '/api/me', { token, body: { nickname: nick } });
    expect(renamed.status).toBe(200);
  }
  return { token, id: res.body.account.id as string, cookie: res.headers.get('set-cookie') };
}

describe('Grundlagen', () => {
  it('beantwortet den Health-Check', async () => {
    expect(await call('GET', '/api/health')).toMatchObject({ status: 200, body: { ok: true } });
  });

  it('verlangt Anmeldung und meldet Fehler einheitlich', async () => {
    const res = await call('GET', '/api/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
    expect((await call('GET', '/api/unbekannt')).status).toBe(404);
  });

  it('antwortet auf Preflight nur für erlaubte Ursprünge', async () => {
    const ok = await call('OPTIONS', '/api/me', {
      headers: { origin: 'https://app.example', 'access-control-request-method': 'GET' },
    });
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://app.example');
    expect(ok.headers.get('access-control-allow-credentials')).toBe('true');
    const bad = await call('OPTIONS', '/api/me', {
      headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' },
    });
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('weist ungültige Eingaben mit 400 ab', async () => {
    const guest = await newGuest();
    const bad = await call('PATCH', '/api/me', { token: guest.token, body: { nickname: 5 } });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('invalid_request');
    expect((await call('GET', '/api/games/kein-uuid', { token: guest.token })).status).toBe(400);
    const filtered = await call('PATCH', '/api/me', { token: guest.token, body: { nickname: 'Nazi123' } });
    expect(filtered.status).toBe(400);
    expect(filtered.body.error.code).toBe('invalid_nickname');
  });
});

describe('Gast und Sitzung', () => {
  it('legt einen Gast an und akzeptiert Bearer-Token wie Cookie', async () => {
    const guest = await newGuest();
    const viaToken = await call('GET', '/api/me', { token: guest.token });
    expect(viaToken.body.account).toMatchObject({ id: guest.id, isGuest: true, email: null });
    const cookie = guest.cookie!.split(';')[0]!;
    expect(cookie).toMatch(/^oq_session=/);
    expect(guest.cookie).toContain('HttpOnly');
    const viaCookie = await call('GET', '/api/me', { cookie });
    expect(viaCookie.body.account.id).toBe(guest.id);
  });

  it('gibt bei erneutem Aufruf mit Sitzung denselben Gast zurück', async () => {
    const guest = await newGuest();
    const again = await call('POST', '/api/guest', { token: guest.token });
    expect(again.status).toBe(200);
    expect(again.body.account.id).toBe(guest.id);
  });

  it('begrenzt neue Gäste pro IP', async () => {
    for (let i = 0; i < 20; i++) expect((await call('POST', '/api/guest', { ip: '5.5.5.5' })).status).toBe(201);
    const res = await call('POST', '/api/guest', { ip: '5.5.5.5' });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('rate_limited');
  });

  it('beendet die Sitzung beim Abmelden', async () => {
    const guest = await newGuest();
    await call('POST', '/api/auth/logout', { token: guest.token });
    expect((await call('GET', '/api/me', { token: guest.token })).status).toBe(401);
  });

  it('vergibt Spitznamen nur einmal', async () => {
    await newGuest('Quizkönig');
    const other = await newGuest();
    const res = await call('PATCH', '/api/me', { token: other.token, body: { nickname: 'quizkönig' } });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('nickname_taken');
  });
});

describe('Anmeldung per E-Mail', () => {
  it('sichert einen Gast per Code und behält das Konto', async () => {
    const guest = await newGuest();
    const req = await call('POST', '/api/auth/request', { token: guest.token, body: { email: 'Gast@Example.com' } });
    expect(req.status).toBe(200);
    expect(env.mailer.outbox).toHaveLength(1);
    const { code } = lastLogin(env.mailer);

    const wrong = await call('POST', '/api/auth/verify-code', { body: { email: 'gast@example.com', code: '000000' } });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe('invalid_code');

    const ok = await call('POST', '/api/auth/verify-code', { body: { email: 'gast@example.com', code } });
    expect(ok.status).toBe(200);
    expect(ok.body.account).toMatchObject({ id: guest.id, isGuest: false, email: 'gast@example.com' });
    expect(ok.body.created).toBe(true);
    const me = await call('GET', '/api/me', { token: ok.body.sessionToken });
    expect(me.body.account.email).toBe('gast@example.com');
  });

  it('meldet per Link an und setzt ein Cookie', async () => {
    await call('POST', '/api/auth/request', { body: { email: 'neu@example.com' } });
    const { token } = lastLogin(env.mailer);
    const res = await call('POST', '/api/auth/verify-link', { body: { token } });
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain('oq_session=');
    const again = await call('POST', '/api/auth/verify-link', { body: { token } });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('invalid_token');
  });

  it('lehnt ungültige Adressen ab', async () => {
    const res = await call('POST', '/api/auth/request', { body: { email: 'kaputt' } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_email');
  });
});

describe('Freundespartie über die API', () => {
  it('spielt Einladung, Beitritt und mehrere Züge', async () => {
    const alice = await newGuest('Alice');
    const bob = await newGuest('Bob');

    const created = await call('POST', '/api/games', { token: alice.token });
    expect(created.status).toBe(201);
    const { gameId, inviteCode } = created.body;

    // Einladungsvorschau braucht kein Konto und verrät keine IDs.
    const preview = await call('GET', `/api/invites/${inviteCode}`);
    expect(preview.body).toEqual({ creator: { nickname: 'Alice', avatar: null }, expired: false });

    expect((await call('POST', `/api/invites/${inviteCode}/join`)).status).toBe(401);
    expect((await call('POST', `/api/invites/${inviteCode}/join`, { token: alice.token })).body.error.code).toBe('self_join');
    const joined = await call('POST', `/api/invites/${inviteCode}/join`, { token: bob.token });
    expect(joined.body.gameId).toBe(gameId);

    const detail = await call('GET', `/api/games/${gameId}`, { token: alice.token });
    expect(detail.body.status).toBe('active');
    expect(detail.body.opponent.nickname).toBe('Bob');
    const choice = detail.body.view.rounds[0].categoryChoices[0];

    // Bob ist nicht dran.
    expect((await call('POST', `/api/games/${gameId}/category`, { token: bob.token, body: { categoryId: choice } })).status).toBe(400);
    expect((await call('GET', `/api/games/${gameId}/question`, { token: bob.token })).status).toBe(409);

    const chosen = await call('POST', `/api/games/${gameId}/category`, { token: alice.token, body: { categoryId: choice } });
    expect(chosen.status).toBe(200);
    expect(chosen.body.view.rounds[0].categoryId).toBe(choice);

    const q = await call('GET', `/api/games/${gameId}/question`, { token: alice.token });
    expect(q.status).toBe(200);
    expect(q.body.answers).toHaveLength(4);
    expect(JSON.stringify(q.body)).not.toMatch(/correct/i);

    const answer = await call('POST', `/api/games/${gameId}/answer`, { token: alice.token, body: { choice: 2 } });
    expect(answer.status).toBe(200);
    expect(typeof answer.body.correct).toBe('boolean');
    expect(answer.body.correctIndex).toBeGreaterThanOrEqual(0);

    expect((await call('POST', `/api/games/${gameId}/answer`, { token: alice.token, body: { choice: 7 } })).status).toBe(400);

    const list = await call('GET', '/api/games', { token: bob.token });
    expect(list.body.games).toHaveLength(1);
    expect(list.body.games[0]).toMatchObject({ id: gameId, myTurn: false });

    const forfeit = await call('POST', `/api/games/${gameId}/forfeit`, { token: bob.token });
    expect(forfeit.body.status).toBe('forfeited');
  });

  it('zieht Einladungen zurück und kennt fremde Partien nicht', async () => {
    const alice = await newGuest();
    const eve = await newGuest();
    const { gameId } = (await call('POST', '/api/games', { token: alice.token })).body;
    expect((await call('GET', `/api/games/${gameId}`, { token: eve.token })).status).toBe(403);
    expect((await call('DELETE', `/api/games/${gameId}`, { token: eve.token })).status).toBe(403);
    expect((await call('DELETE', `/api/games/${gameId}`, { token: alice.token })).status).toBe(200);
    expect((await call('GET', `/api/games/${gameId}`, { token: alice.token })).status).toBe(404);
  });

  it('begrenzt Gäste auf drei gleichzeitige Partien', async () => {
    const guest = await newGuest();
    for (let i = 0; i < 3; i++) expect((await call('POST', '/api/games', { token: guest.token })).status).toBe(201);
    const res = await call('POST', '/api/games', { token: guest.token });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('limit_reached');
  });

  it('verhindert Beitritt nach einer Blockierung', async () => {
    const alice = await newGuest();
    const bob = await newGuest();
    expect((await call('POST', `/api/blocks/${alice.id}`, { token: bob.token })).status).toBe(200);
    const { inviteCode } = (await call('POST', '/api/games', { token: alice.token })).body;
    const res = await call('POST', `/api/invites/${inviteCode}/join`, { token: bob.token });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('blocked');
    expect((await call('DELETE', `/api/blocks/${alice.id}`, { token: bob.token })).status).toBe(200);
    expect((await call('POST', `/api/invites/${inviteCode}/join`, { token: bob.token })).status).toBe(200);
  });
});

describe('Zufallsgegner über die API', () => {
  it('paart zwei Spieler', async () => {
    const alice = await newGuest();
    const bob = await newGuest();
    expect((await call('POST', '/api/matchmaking', { token: alice.token })).body).toEqual({ matched: false });
    expect((await call('GET', '/api/matchmaking', { token: alice.token })).body).toMatchObject({ waiting: true });
    const found = await call('POST', '/api/matchmaking', { token: bob.token });
    expect(found.body.matched).toBe(true);
    const poll = await call('GET', '/api/matchmaking', { token: alice.token });
    expect(poll.body).toMatchObject({ matched: true, gameId: found.body.gameId });
  });

  it('lässt Spieler die Suche abbrechen', async () => {
    const alice = await newGuest();
    await call('POST', '/api/matchmaking', { token: alice.token });
    await call('DELETE', '/api/matchmaking', { token: alice.token });
    expect((await call('GET', '/api/matchmaking', { token: alice.token })).body).toMatchObject({ waiting: false });
  });
});
