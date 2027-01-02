import { beforeEach, describe, expect, it } from 'vitest';
import type { Hono } from 'hono';
import { createApp } from '../src/app';
import { certFingerprintsFromEnv } from '../src/app-links';
import { operatorFromEnv } from '../src/operator';
import { defaultAvatar, formatAvatar, GAME_CONFIG } from '@openquiz/core';
import { createTestEnv, lastLogin, seedQuestions, type TestEnv } from '../../../packages/server/test/helpers';

let env: TestEnv;
let app: Hono<any>;

beforeEach(async () => {
  env = await createTestEnv();
  await seedQuestions(env.deps.db);
  app = createApp({
    services: env.services,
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
    // Testdaten und erwartete Meldungen sind deutsch; ohne den Kopf gälte Englisch.
    'accept-language': 'de',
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

  // Ohne Grenze liest die API jeden Körper ganz in den Speicher, schon vor der Anmeldung.
  it.each([
    ['mit Content-Length', true],
    ['ohne Content-Length (gestreamt)', false],
  ])('lehnt zu große Anfragen ab, %s', async (_name, declared) => {
    const post = async (email: string) => {
      const body = JSON.stringify({ email });
      const res = await app.request('/api/auth/request', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://app.example',
          ...(declared ? { 'content-length': String(Buffer.byteLength(body)) } : {}),
        },
        body,
      });
      return { status: res.status, origin: res.headers.get('access-control-allow-origin'), body: (await res.json()) as any };
    };

    expect(await post('x'.repeat(70_000))).toMatchObject({
      status: 413,
      // Auch die Ablehnung darf die App lesen.
      origin: 'https://app.example',
      body: { error: { code: 'payload_too_large' } },
    });
    // Unter der Grenze entscheidet wie bisher die Prüfung der Eingabe.
    expect((await post('x'.repeat(60_000))).body.error.code).toBe('invalid_request');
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

  // Lücke: PUT fehlte in der Liste, die App (fremder Ursprung) konnte keine Frage bearbeiten.
  it('erlaubt im Preflight jede Methode, die eine Route benutzt', async () => {
    const res = await call('OPTIONS', '/api/admin/questions/00000000-0000-0000-0000-000000000000', {
      headers: { origin: 'https://app.example', 'access-control-request-method': 'PUT' },
    });
    expect(res.headers.get('access-control-allow-origin')).toBe('https://app.example');
    const allowed = res.headers.get('access-control-allow-methods')!.split(',');
    expect(allowed).toContain('PUT');
    // ALL sind die Middlewares.
    const used = app.routes.map((r) => r.method).filter((m) => m !== 'ALL');
    expect(allowed).toEqual(expect.arrayContaining([...new Set(used)]));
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

  it('speichert den gewählten Avatar und nimmt ihn mit null zurück', async () => {
    const guest = await newGuest();
    const set = await call('PATCH', '/api/me', { token: guest.token, body: { avatar: 'fuchs-3-1' } });
    expect(set.status).toBe(200);
    expect(set.body.account).toMatchObject({ avatar: 'fuchs-3-1' });
    const bad = await call('PATCH', '/api/me', { token: guest.token, body: { avatar: 'fuchs-3-9' } });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('invalid_avatar');
    expect((await call('GET', '/api/me', { token: guest.token })).body.account.avatar).toBe('fuchs-3-1');
    const reset = await call('PATCH', '/api/me', { token: guest.token, body: { avatar: null } });
    expect(reset.body.account.avatar).toBeNull();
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

  it('nimmt die IP, die der eigene Proxy angehängt hat, nicht die vom Client behauptete', async () => {
    for (let i = 0; i < 20; i++) expect((await call('POST', '/api/guest', { ip: `9.9.9.${i}, 6.6.6.6` })).status).toBe(201);
    expect((await call('POST', '/api/guest', { ip: '9.9.9.99, 6.6.6.6' })).status).toBe(429);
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

    const wrong = await call('POST', '/api/auth/verify-code', {
      token: guest.token,
      body: { email: 'gast@example.com', code: '000000' },
    });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe('invalid_code');

    const ok = await call('POST', '/api/auth/verify-code', { token: guest.token, body: { email: 'gast@example.com', code } });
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

  it('sichert den Gast nicht, wenn eine andere Sitzung den Code einlöst', async () => {
    const attacker = await newGuest();
    await call('POST', '/api/auth/request', { token: attacker.token, body: { email: 'opfer@example.com' } });
    const res = await call('POST', '/api/auth/verify-code', { body: { email: 'opfer@example.com', code: lastLogin(env.mailer).code } });
    expect(res.status).toBe(200);
    expect(res.body.account.id).not.toBe(attacker.id);
    const me = await call('GET', '/api/me', { token: attacker.token });
    expect(me.body.account).toMatchObject({ id: attacker.id, isGuest: true, email: null });
  });

  it('lehnt ungültige Adressen ab', async () => {
    const res = await call('POST', '/api/auth/request', { body: { email: 'kaputt' } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_email');
  });
});

describe('Schutz vor CSRF', () => {
  it('setzt das Cookie auch unter HTTPS mit SameSite=Lax', async () => {
    const secure = createApp({ services: env.services, corsOrigins: ['https://app.example'], trustProxy: false, cookieSecure: true });
    const res = await secure.request('/api/guest', { method: 'POST' });
    const cookie = res.headers.get('set-cookie')!;
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
  });

  // Lücke: Ein Formular einer fremden Seite (text/plain, Cookie des Admins) machte ein Konto zum Admin.
  it('lehnt schreibende Anfragen fremder Ursprünge ab, auch als text/plain', async () => {
    const guest = await newGuest();
    const cookie = guest.cookie!.split(';')[0]!;
    const forged = await app.request('/api/me', {
      method: 'PATCH',
      headers: { cookie, origin: 'https://evil.example', 'content-type': 'text/plain' },
      body: JSON.stringify({ nickname: 'Gekapert' }),
    });
    expect(forged.status).toBe(403);
    expect(((await forged.json()) as { error: { code: string } }).error.code).toBe('forbidden');
    const loginRequest = await call('POST', '/api/auth/request', {
      cookie,
      headers: { origin: 'null' },
      body: { email: 'csrf@example.com' },
    });
    expect(loginRequest.status).toBe(403);
    expect(env.mailer.outbox).toHaveLength(0);
  });

  it('lässt erlaubte Ursprünge, Lesezugriffe und Anfragen ohne Origin durch', async () => {
    const guest = await newGuest();
    const ok = await call('PATCH', '/api/me', { token: guest.token, headers: { origin: 'https://app.example' }, body: { nickname: 'Erlaubt' } });
    expect(ok.status).toBe(200);
    expect((await call('GET', '/api/me', { token: guest.token, headers: { origin: 'https://evil.example' } })).status).toBe(200);
    expect((await call('PATCH', '/api/me', { token: guest.token, body: { nickname: 'OhneOrigin' } })).status).toBe(200);
  });

  it('prüft den Ursprung auch bei PUT', async () => {
    const admin = await userWithRole('admin');
    const { rows } = await env.deps.db.query('SELECT id FROM questions LIMIT 1');
    const path = `/api/admin/questions/${rows[0]!.id as string}`;
    const edit = (origin: string) => call('PUT', path, { token: admin.token, headers: { origin }, body: newQuestion() });
    const forged = await edit('https://evil.example');
    expect(forged.status).toBe(403);
    expect(forged.body.error.code).toBe('forbidden');
    expect((await edit('https://app.example')).status).toBe(200);
  });
});

describe('Sprache', () => {
  it('meldet Fehler auf Deutsch, wenn nichts anderes verlangt wird', async () => {
    const res = await call('GET', '/api/me');
    expect(res.body.error.message).toBe('Bitte melde dich an');
  });

  it('übersetzt Fehlermeldungen ins Englische', async () => {
    const headers = { 'accept-language': 'en-US,en;q=0.9,de;q=0.5' };
    expect((await call('GET', '/api/me', { headers })).body.error.message).toBe('Please sign in');
    expect((await call('GET', '/api/unbekannt', { headers })).body.error.message).toBe('Not found');
    const bad = await call('POST', '/api/auth/request', { headers, body: { email: 'kaputt' } });
    expect(bad.body.error).toMatchObject({ code: 'invalid_email', message: 'Please enter a valid email address' });
  });

  // Fehler: Die Berechtigungsmeldungen kamen als Variable statt als Literal und blieben deutsch.
  it('übersetzt fehlende Berechtigungen und nennt die eingestellten Schwellen', async () => {
    const guest = await newGuest();
    const res = await call('POST', '/api/contributions', {
      token: guest.token,
      headers: { 'accept-language': 'en' },
      body: { categoryId: 'geografie', text: 'Wie heißt die Hauptstadt?', answers: ['a', 'b', 'c', 'd'], correctIndex: 0 },
    });
    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe('You can submit questions after 15 games with a secured account that is at least 7 days old.');
  });

  it('übersetzt Meldungen mit eingesetzten Werten', async () => {
    const guest = await newGuest();
    for (let i = 0; i < GAME_CONFIG.maxActiveGamesGuest; i++) await call('POST', '/api/games', { token: guest.token });
    const res = await call('POST', '/api/games', { token: guest.token, headers: { 'accept-language': 'en' } });
    expect(res.body.error.message).toMatch(/^As a guest you can play at most \d+ games at once\./);
  });

  it('vergibt neue Spitznamen in der Sprache des Clients', async () => {
    const headers = { 'accept-language': 'en' };
    const animals = /^(Fox|Lynx|Badger|Hedgehog|Otter|Beaver|Falcon|Eagle|Owl|Raven|Wolf|Bear|Hare|Stag|Moose|Marten|Woodpecker|Crane|Stork|Penguin|Dolphin|Seal|Whale|Panda|Koala|Tiger|Puma|Gecko|Newt|Puffin)\d+$/;
    expect((await call('POST', '/api/guest', { headers })).body.account.nickname).toMatch(animals);
    await call('POST', '/api/auth/request', { headers, body: { email: 'neu@example.org' } });
    const body = { email: 'neu@example.org', code: lastLogin(env.mailer).code };
    expect((await call('POST', '/api/auth/verify-code', { headers, body })).body.account.nickname).toMatch(animals);
  });

  it('schickt die Login-Mail in der gewünschten Sprache', async () => {
    await call('POST', '/api/auth/request', { headers: { 'accept-language': 'en' }, body: { email: 'en@example.org' } });
    await call('POST', '/api/auth/request', { body: { email: 'de@example.org' } });
    const [en, de] = env.mailer.outbox;
    expect(en!.subject).toMatch(/^Your OpenQuiz login/);
    expect(de!.subject).toMatch(/^Dein OpenQuiz-Login/);
  });
});

describe('Fragetypen der Oberfläche', () => {
  const types = async (id: string) =>
    (await env.deps.db.query<{ question_types: string[] }>('SELECT question_types FROM accounts WHERE id = $1', [id])).rows[0]!.question_types;

  it('nimmt sie aus jeder Anfrage; ohne Angabe gilt nur Text, der Postfach-Abruf ändert nichts', async () => {
    const guest = await newGuest();
    await call('GET', '/api/me?questionTypes=text,image', { token: guest.token });
    expect(await types(guest.id)).toEqual(['image', 'text']);
    await call('GET', '/api/notifications', { token: guest.token });
    expect(await types(guest.id)).toEqual(['image', 'text']);
    await call('GET', '/api/me', { token: guest.token });
    expect(await types(guest.id)).toEqual(['text']);
  });

  it('startet für eine alte App keine Uhr und bittet sie in ihrer Sprache um ein Update', async () => {
    const inviter = await newGuest('Ada');
    const joiner = await newGuest('Bob');
    const invite = await call('POST', '/api/games', { token: inviter.token });
    const joined = await call('POST', `/api/invites/${invite.body.inviteCode}/join`, { token: joiner.token });
    const gameId = joined.body.gameId as string;
    const game = await call('GET', `/api/games/${gameId}`, { token: joiner.token });
    const categoryId = game.body.view.rounds[0].categoryChoices[0] as string;
    await env.deps.db.query("UPDATE categories SET question_type = 'image' WHERE id = $1", [categoryId]);

    const body = { categoryId };
    const refused = await call('POST', `/api/games/${gameId}/category`, { token: joiner.token, body });
    expect(refused).toMatchObject({ status: 409, body: { error: { code: 'update_required' } } });
    expect((await call('POST', `/api/games/${gameId}/category?questionTypes=text,image`, { token: joiner.token, body })).status).toBe(200);
    const question = await call('GET', `/api/games/${gameId}/question`, { token: joiner.token, headers: { 'accept-language': 'en' } });
    expect(question.status).toBe(409);
    expect(question.body.error.message).toBe('Please update the app to play this category. In a browser, reloading the page is enough.');
    expect((await call('GET', `/api/games/${gameId}/question?questionTypes=text,image`, { token: joiner.token })).status).toBe(200);
  });
});

describe('Duellfragen über die API', () => {
  const TYPES = '?questionTypes=text,estimate,zoom';
  let bobToken: string;

  /** Alle Kategorien auf einen Fragetyp gestellt, Partie begonnen, erste Frage des Eingeladenen offen. */
  async function openDuelQuestion(type: 'estimate' | 'zoom') {
    await env.deps.db.query('UPDATE categories SET question_type = $1', [type]);
    if (type === 'estimate') {
      await env.deps.db.query(
        `UPDATE question_versions SET answers = '{}', correct_index = 0,
           estimate_target = 2962, estimate_min = 2000, estimate_max = 4000, estimate_step = 10, estimate_unit = 'm'`,
      );
    }
    const alice = await newGuest('Alice');
    const bob = await newGuest('Bob');
    bobToken = bob.token;
    await call('GET', `/api/me${TYPES}`, { token: alice.token });
    const { gameId, inviteCode } = (await call('POST', `/api/games${TYPES}`, { token: alice.token })).body;
    await call('POST', `/api/invites/${inviteCode}/join${TYPES}`, { token: bob.token });
    const detail = await call('GET', `/api/games/${gameId}${TYPES}`, { token: bob.token });
    const categoryId = detail.body.view.rounds[0].categoryChoices[0];
    await call('POST', `/api/games/${gameId}/category${TYPES}`, { token: bob.token, body: { categoryId } });
    await call('GET', `/api/games/${gameId}/question${TYPES}`, { token: bob.token });
    return (body: unknown) => call('POST', `/api/games/${gameId}/answer${TYPES}`, { token: bob.token, body });
  }

  it('zeigt zur Schätzfrage den Regler, aber nicht die Lösung', async () => {
    await openDuelQuestion('estimate');
    const gameId = (await env.deps.db.query<{ id: string }>('SELECT id FROM games')).rows[0]!.id;
    const token = bobToken;
    const res = await call('GET', `/api/games/${gameId}/question${TYPES}`, { token });
    expect(res.body.answers).toEqual([]);
    expect(res.body.estimate).toEqual({ min: 2000, max: 4000, step: 10, unit: 'm' });
    expect(JSON.stringify(res.body)).not.toContain('2962');
  });

  it('nimmt den Wert einer Schätzfrage an', async () => {
    const answer = await openDuelQuestion('estimate');
    expect((await answer({ choice: null, estimate: 'viel' })).status).toBe(400);
    const res = await answer({ choice: null, estimate: 2900.5 });
    expect(res.status).toBe(200);
    expect(res.body.duel).toMatchObject({ kind: 'estimate', target: 2962, mine: { point: null, estimate: 2900.5 } });
  });

  it('nimmt die Antwortzeit des Clients einer Zoomfrage an', async () => {
    const answer = await openDuelQuestion('zoom');
    env.clock.advance(1500);
    const res = await answer({ choice: 0, clientMs: 900.4 });
    expect(res.status).toBe(200);
    expect(res.body.duel).toMatchObject({ kind: 'zoom', mine: { elapsedMs: 900 } });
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
    expect(preview.body).toEqual({ creator: { nickname: 'Alice', avatar: formatAvatar(defaultAvatar(alice.id)), flame: 0 }, expired: false, language: 'de' });

    expect((await call('POST', `/api/invites/${inviteCode}/join`)).status).toBe(401);
    expect((await call('POST', `/api/invites/${inviteCode}/join`, { token: alice.token })).body.error.code).toBe('self_join');
    const joined = await call('POST', `/api/invites/${inviteCode}/join`, { token: bob.token });
    expect(joined.body.gameId).toBe(gameId);

    const detail = await call('GET', `/api/games/${gameId}`, { token: alice.token });
    expect(detail.body.status).toBe('active');
    expect(detail.body.opponent.nickname).toBe('Bob');
    const choice = detail.body.view.rounds[0].categoryChoices[0];

    // Der Eingeladene (Bob) beginnt, Alice ist nicht dran.
    expect((await call('POST', `/api/games/${gameId}/category`, { token: alice.token, body: { categoryId: choice } })).status).toBe(400);
    expect((await call('GET', `/api/games/${gameId}/question`, { token: alice.token })).status).toBe(409);

    const chosen = await call('POST', `/api/games/${gameId}/category`, { token: bob.token, body: { categoryId: choice } });
    expect(chosen.status).toBe(200);
    expect(chosen.body.view.rounds[0].categoryId).toBe(choice);

    const q = await call('GET', `/api/games/${gameId}/question`, { token: bob.token });
    expect(q.status).toBe(200);
    expect(q.body.answers).toHaveLength(4);
    expect(JSON.stringify(q.body)).not.toMatch(/correct/i);

    const answer = await call('POST', `/api/games/${gameId}/answer`, { token: bob.token, body: { choice: 2 } });
    expect(answer.status).toBe(200);
    expect(typeof answer.body.correct).toBe('boolean');
    expect(answer.body.correctIndex).toBeGreaterThanOrEqual(0);

    expect((await call('POST', `/api/games/${gameId}/answer`, { token: bob.token, body: { choice: 7 } })).status).toBe(400);

    const list = await call('GET', '/api/games', { token: alice.token });
    expect(list.body.games).toHaveLength(1);
    expect(list.body.games[0]).toMatchObject({ id: gameId, myTurn: false });

    const forfeit = await call('POST', `/api/games/${gameId}/forfeit`, { token: bob.token });
    expect(forfeit.body.status).toBe('forfeited');

    // Alice hat nicht gezogen: Für sie ist das Ergebnis neu, bis sie es angesehen hat.
    const newResult = async (token: string) => (await call('GET', '/api/games', { token })).body.games[0].newResult;
    expect(await newResult(alice.token)).toBe(true);
    expect((await call('POST', `/api/games/${gameId}/seen`, { token: (await newGuest()).token })).status).toBe(403);
    expect((await call('POST', `/api/games/${gameId}/seen`, { token: alice.token })).status).toBe(200);
    expect(await newResult(alice.token)).toBe(false);

    const rematch = await call('POST', `/api/games/${gameId}/rematch`, { token: bob.token });
    expect(rematch.status).toBe(201);
    expect(rematch.body.gameId).not.toBe(gameId);
    const next = await call('GET', `/api/games/${rematch.body.gameId}`, { token: alice.token });
    expect(next.body).toMatchObject({ status: 'active', mode: 'friend', opponent: { nickname: 'Bob' }, rematch: true, canDeclineRematch: true });

    // Alice ist eingeladen und lehnt ab; Bob (der Einladende) kann das nicht.
    expect((await call('POST', `/api/games/${rematch.body.gameId}/rematch/decline`, { token: bob.token })).status).toBe(403);
    const declined = await call('POST', `/api/games/${rematch.body.gameId}/rematch/decline`, { token: alice.token });
    expect(declined.status).toBe(200);
    expect(declined.body.status).toBe('cancelled');
    expect((await call('POST', `/api/games/${rematch.body.gameId}/rematch/decline`, { token: alice.token })).status).toBe(409);
  });

  it('speichert Gegner als Freunde und fordert sie direkt heraus', async () => {
    const alice = await newGuest('Alice');
    const bob = await newGuest('Bob');
    const link = (await call('POST', '/api/invite-link', { token: alice.token })).body;
    const { gameId } = (await call('POST', `/api/invites/${link.inviteCode}/join`, { token: bob.token })).body;
    const bobId = (await call('GET', `/api/games/${gameId}`, { token: alice.token })).body.opponent.id;
    await call('POST', `/api/games/${gameId}/forfeit`, { token: bob.token });

    expect((await call('POST', `/api/friends/${bobId}`)).status).toBe(401);
    expect((await call('POST', '/api/friends/kein-uuid', { token: alice.token })).status).toBe(400);
    expect((await call('POST', `/api/friends/${bobId}`, { token: alice.token })).status).toBe(200);
    expect((await call('GET', `/api/games/${gameId}`, { token: alice.token })).body.opponentIsFriend).toBe(true);
    expect((await call('GET', '/api/friends', { token: alice.token })).body.friends).toEqual([
      { id: bobId, nickname: 'Bob', avatar: null, flame: 0, isGuest: true, gameId: null, record: { won: 1, lost: 0, drawn: 0 } },
    ]);

    const challenge = await call('POST', `/api/friends/${bobId}/game`, { token: alice.token });
    expect(challenge.status).toBe(201);
    expect((await call('GET', '/api/friends', { token: alice.token })).body.friends[0].gameId).toBe(challenge.body.gameId);

    expect((await call('DELETE', `/api/friends/${bobId}`, { token: alice.token })).status).toBe(200);
    expect((await call('GET', '/api/friends', { token: alice.token })).body.friends).toEqual([]);
    expect((await call('POST', `/api/friends/${bobId}/game`, { token: alice.token })).status).toBe(404);
  });

  it('startet Partien über den persönlichen Einladungslink', async () => {
    const alice = await newGuest('Alice');
    const bob = await newGuest('Bob');
    expect((await call('POST', '/api/invite-link')).status).toBe(401);
    const link = await call('POST', '/api/invite-link', { token: alice.token });
    expect(link.status).toBe(200);
    const { inviteCode } = link.body;
    expect((await call('POST', '/api/invite-link', { token: alice.token })).body.inviteCode).toBe(inviteCode);

    const preview = await call('GET', `/api/invites/${inviteCode}`);
    expect(preview.body).toEqual({ creator: { nickname: 'Alice', avatar: formatAvatar(defaultAvatar(alice.id)), flame: 0 }, expired: false, language: 'de' });

    const joined = await call('POST', `/api/invites/${inviteCode}/join`, { token: bob.token });
    expect(joined.status).toBe(200);
    const detail = await call('GET', `/api/games/${joined.body.gameId}`, { token: alice.token });
    expect(detail.body).toMatchObject({ status: 'active', mode: 'friend', opponent: { nickname: 'Bob' } });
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

  it('begrenzt Gäste auf fünf gleichzeitige Partien', async () => {
    const guest = await newGuest();
    for (let i = 0; i < GAME_CONFIG.maxActiveGamesGuest; i++) expect((await call('POST', '/api/games', { token: guest.token })).status).toBe(201);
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

// ---------------------------------------------------------------------------
// Rollen, Beiträge, Review, Administration
// ---------------------------------------------------------------------------

import { createSession } from '../../../packages/server/src/auth/sessions';
import { makeUser, type TestRole } from '../../../packages/server/test/helpers';

async function userWithRole(role: TestRole) {
  const id = await makeUser(env.deps.db, role);
  const token = await createSession(env.deps.db, id, env.clock.now, 30);
  return { id, token };
}

const newQuestion = (n = 1) => ({
  categoryId: 'sport',
  text: `Wie viele Spieler stehen bei Mannschaft ${n} auf dem Feld?`,
  answers: ['9', '10', '11', '12'],
  correctIndex: 2,
});

describe('Rollen über die API', () => {
  it('liefert Rolle und Fortschritt mit dem Konto', async () => {
    const author = await userWithRole('author');
    const me = await call('GET', '/api/me', { token: author.token });
    expect(me.body.role).toBe('author');
    expect(me.body.progress).toMatchObject({ gamesPlayed: 20 });
    expect(me.body.permissions).toEqual(expect.arrayContaining(['submit_question', 'propose_correction']));
    expect(me.body.permissions).not.toContain('review_submission');
    const guest = await newGuest();
    const guestMe = (await call('GET', '/api/me', { token: guest.token })).body;
    expect(guestMe.role).toBe('player');
    expect(guestMe.permissions).not.toContain('submit_question');
  });

  it('liefert die Kategorien öffentlich', async () => {
    const res = await call('GET', '/api/categories');
    expect(res.status).toBe(200);
    expect(res.body.categories.map((c: { id: string }) => c.id)).toContain('sport');
  });

  it('spielt den Beitrags-Workflow durch: einreichen, prüfen, freigeben', async () => {
    const author = await userWithRole('author');
    const reviewer = await userWithRole('reviewer');
    const player = await userWithRole('player');

    expect((await call('POST', '/api/contributions', { token: player.token, body: newQuestion() })).status).toBe(403);
    expect((await call('POST', '/api/contributions', { body: newQuestion() })).status).toBe(401);
    const bad = await call('POST', '/api/contributions', { token: author.token, body: { ...newQuestion(), answers: ['a', 'b'] } });
    expect(bad.status).toBe(400);

    const created = await call('POST', '/api/contributions', { token: author.token, body: newQuestion() });
    expect(created.status).toBe(201);
    const mine = await call('GET', '/api/contributions', { token: author.token });
    expect(mine.body.contributions[0]).toMatchObject({ status: 'pending', kind: 'new_question' });

    expect((await call('GET', '/api/review/queue', { token: author.token })).status).toBe(403);
    const queue = await call('GET', '/api/review/queue', { token: reviewer.token });
    expect(queue.body.contributions).toHaveLength(1);
    const contributionId = queue.body.contributions[0].id;

    const decided = await call('POST', `/api/review/contributions/${contributionId}`, {
      token: reviewer.token,
      body: { decision: 'accept', note: 'Gut' },
    });
    expect(decided.status).toBe(200);
    expect((await call('GET', '/api/contributions', { token: author.token })).body.contributions[0].status).toBe('accepted');
    const again = await call('POST', `/api/review/contributions/${contributionId}`, { token: reviewer.token, body: { decision: 'reject' } });
    expect(again.status).toBe(409);
  });

  it('nimmt Meldungen von gesehenen Fragen an und sperrt bei genug Gewicht', async () => {
    const { rows } = await env.deps.db.query("SELECT id FROM questions WHERE status = 'approved' LIMIT 1");
    const qid = rows[0]!.id as string;
    const a = await userWithRole('player');
    const b = await userWithRole('player');
    expect((await call('POST', `/api/questions/${qid}/report`, { token: a.token, body: { reason: 'unclear' } })).body.error.code).toBe('not_seen');
    for (const u of [a, b]) await env.deps.db.query('INSERT INTO seen_questions (account_id, question_id) VALUES ($1, $2)', [u.id, qid]);
    expect((await call('POST', `/api/questions/${qid}/report`, { token: a.token, body: { reason: 'unclear' } })).body).toEqual({ locked: false });
    expect((await call('POST', `/api/questions/${qid}/report`, { token: b.token, body: { reason: 'nonsense' } })).status).toBe(400);
    expect((await call('POST', `/api/questions/${qid}/report`, { token: b.token, body: { reason: 'wrong_answer', comment: 'x'.repeat(501) } })).status).toBe(400);
    expect((await call('POST', `/api/questions/${qid}/report`, { token: b.token, body: { reason: 'wrong_answer', comment: 'Richtig ist B.' } })).body).toEqual({ locked: true });

    const reviewer = await userWithRole('reviewer');
    const queue = await call('GET', '/api/review/queue', { token: reviewer.token });
    expect(queue.body.reportedQuestions).toHaveLength(1);
    expect(queue.body.reportedQuestions[0].comments).toEqual([{ reason: 'wrong_answer', text: 'Richtig ist B.' }]);
    expect((await call('POST', `/api/review/questions/${qid}/release`, { token: reviewer.token })).status).toBe(200);
  });

  it('beschränkt die Administration auf Admins', async () => {
    const reviewer = await userWithRole('reviewer');
    const admin = await userWithRole('admin');
    expect((await call('GET', '/api/admin/questions', { token: reviewer.token })).status).toBe(403);

    const list = await call('GET', '/api/admin/questions?categoryId=sport&limit=3', { token: admin.token });
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(8);
    expect(list.body.questions).toHaveLength(3);
    const qid = list.body.questions[0].id;

    expect((await call('GET', '/api/admin/questions?status=kaputt', { token: admin.token })).status).toBe(400);
    expect((await call('POST', `/api/admin/questions/${qid}/status`, { token: reviewer.token, body: { status: 'removed' } })).status).toBe(403);
    expect((await call('POST', `/api/admin/questions/${qid}/status`, { token: admin.token, body: { status: 'removed' } })).status).toBe(200);
    expect((await call('GET', '/api/admin/questions?status=removed', { token: admin.token })).body.total).toBe(1);

    const edited = await call('PUT', `/api/admin/questions/${qid}`, { token: admin.token, body: newQuestion(5) });
    expect(edited.status).toBe(200);

    const found = await call('GET', `/api/admin/accounts?search=spieler`, { token: admin.token });
    expect(found.body.accounts.length).toBeGreaterThan(0);
    const target = found.body.accounts.find((a: { id: string }) => a.id === reviewer.id);
    const appointed = await userWithRole('player');
    const appoint = `/api/admin/accounts/${appointed.id}/reviewer`;
    expect((await call('POST', appoint, { token: reviewer.token, body: { isReviewer: true } })).status).toBe(403);
    expect((await call('POST', appoint, { token: admin.token, body: { isReviewer: true } })).status).toBe(200);
    expect((await call('GET', '/api/me', { token: appointed.token })).body.role).toBe('reviewer');
    expect((await call('POST', `/api/admin/accounts/${target.id}/admin`, { token: admin.token, body: { isAdmin: true } })).status).toBe(200);
    expect((await call('GET', '/api/me', { token: reviewer.token })).body.role).toBe('admin');
  });

  it('filtert Fragen und Konten und löscht Konten', async () => {
    const admin = await userWithRole('admin');
    const player = await userWithRole('player');
    const as = { token: admin.token };

    expect((await call('GET', '/api/admin/questions?language=en', as)).body.total).toBe(0);
    expect((await call('GET', '/api/admin/questions?sort=plays_desc&limit=1', as)).body.questions[0].plays).toBe(0);
    expect((await call('GET', '/api/admin/questions?sort=kaputt', as)).status).toBe(400);

    const found = await call('GET', '/api/admin/accounts?status=registered&role=player&minGames=1&maxGames=5', as);
    expect(found.body.accounts.map((a: { id: string }) => a.id)).toEqual([player.id]);
    expect(found.body.total).toBe(1);
    expect((await call('GET', '/api/admin/accounts?role=kaputt', as)).status).toBe(400);
    expect((await call('GET', '/api/admin/accounts?minGames=-1', as)).status).toBe(400);

    expect((await call('DELETE', `/api/admin/accounts/${admin.id}`, { token: player.token })).status).toBe(403);
    expect((await call('DELETE', `/api/admin/accounts/${admin.id}`, as)).status).toBe(409);
    expect((await call('DELETE', `/api/admin/accounts/${player.id}`, as)).status).toBe(200);
    expect((await call('GET', '/api/me', { token: player.token })).status).toBe(401);
    expect((await call('DELETE', `/api/admin/accounts/${player.id}`, as)).status).toBe(404);
  });

  it('gibt die Frage-ID im Spiel heraus, damit Spieler sie melden können', async () => {
    const alice = await newGuest();
    const bob = await newGuest();
    // Bob lädt ein, Alice nimmt an und beginnt.
    const { inviteCode, gameId } = (await call('POST', '/api/games', { token: bob.token })).body;
    await call('POST', `/api/invites/${inviteCode}/join`, { token: alice.token });
    const detail = await call('GET', `/api/games/${gameId}`, { token: alice.token });
    await call('POST', `/api/games/${gameId}/category`, { token: alice.token, body: { categoryId: detail.body.view.rounds[0].categoryChoices[0] } });
    const q = await call('GET', `/api/games/${gameId}/question`, { token: alice.token });
    expect(q.body.questionId).toMatch(/^[0-9a-f-]{36}$/);
    await call('POST', `/api/games/${gameId}/answer`, { token: alice.token, body: { choice: 0 } });
    const report = await call('POST', `/api/questions/${q.body.questionId}/report`, { token: alice.token, body: { reason: 'unclear' } });
    expect(report.status).toBe(200);
  });
});

describe('Ranglisten und Fortschritt über die API', () => {
  it('meldet einen Levelaufstieg, bis die Medaille gezeigt wurde', async () => {
    const guest = await newGuest();
    expect((await call('GET', '/api/me', { token: guest.token })).body.account.levelUp).toBeNull();
    // 450 XP sind Level 4.
    await env.deps.db.query('UPDATE accounts SET xp = 450 WHERE id = $1', [guest.id]);
    expect((await call('GET', '/api/me', { token: guest.token })).body.account.levelUp).toEqual({ from: 1, to: 4 });
    const seen = await call('POST', '/api/me/level-seen', { token: guest.token, body: { level: 4 } });
    expect(seen.body.account.levelUp).toBeNull();

    const locked = await call('PATCH', '/api/me', { token: guest.token, body: { avatar: 'kuh-1-0-1' } });
    expect(locked.status).toBe(403);
    expect(locked.body.error).toMatchObject({ code: 'avatar_locked' });
  });

  it('liefert Level und Serie im Konto und die Ranglisten öffentlich', async () => {
    const guest = await newGuest();
    const me = await call('GET', '/api/me', { token: guest.token });
    expect(me.body.account.level).toMatchObject({ level: 1, xp: 0 });
    expect(me.body.account).toMatchObject({ streakDays: 0, longestStreak: 0, streakShields: 0, nextShieldIn: 7, streakWarning: true, playedToday: false });
    expect(me.body.account.streakWeek).toHaveLength(7);
    const off = await call('PATCH', '/api/me', { token: guest.token, body: { streakWarning: false } });
    expect(off.body.account.streakWarning).toBe(false);

    const empty = await call('GET', '/api/leaderboards/weekly');
    expect(empty.status).toBe(200);
    expect(empty.body).toMatchObject({ kind: 'weekly', entries: [], me: null, minGames: 3 });

    const author = await userWithRole('author');
    await env.deps.db.query('UPDATE accounts SET accepted_contributions = 4 WHERE id = $1', [author.id]);
    const authors = await call('GET', '/api/leaderboards/authors', { token: author.token });
    expect(authors.body.entries).toHaveLength(1);
    expect(authors.body.me).toMatchObject({ value: 4, rank: 1, isMe: true });

    const elo = await call('GET', '/api/leaderboards/elo?securedOnly=1');
    expect(elo.body.entries.every((e: { isGuest: boolean }) => !e.isGuest)).toBe(true);
    expect((await call('GET', '/api/leaderboards/unbekannt')).status).toBe(400);
  });

  it('liefert die eigene Statistik nur angemeldet', async () => {
    expect((await call('GET', '/api/me/stats')).status).toBe(401);
    const alice = await newGuest('Alice');
    const bob = await newGuest('Bob');
    const { inviteCode, gameId } = (await call('POST', '/api/games', { token: alice.token })).body;
    await call('POST', `/api/invites/${inviteCode}/join`, { token: bob.token });
    await call('POST', `/api/games/${gameId}/forfeit`, { token: bob.token });

    const stats = await call('GET', '/api/me/stats', { token: alice.token });
    expect(stats.status).toBe(200);
    expect(stats.body).toMatchObject({ played: 1, won: 1, lost: 0, drawn: 0, mostLostAgainst: [] });
    expect(stats.body.mostWonAgainst).toEqual([expect.objectContaining({ accountId: bob.id, nickname: 'Bob', won: 1 })]);
  });
});

describe('Konto löschen', () => {
  it('verlangt Anmeldung', async () => {
    expect((await call('DELETE', '/api/me')).status).toBe(401);
  });

  it('löscht das Konto, beendet die Sitzung und räumt das Cookie ab', async () => {
    const guest = await newGuest('Weg');
    const cookie = guest.cookie!.split(';')[0]!;

    const res = await call('DELETE', '/api/me', { cookie });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(res.headers.get('set-cookie')).toMatch(/oq_session=;/);

    // Weder Token noch Cookie führen noch zu einem Konto; der Spitzname ist wieder frei.
    expect((await call('GET', '/api/me', { token: guest.token })).status).toBe(401);
    expect((await call('GET', '/api/me', { cookie })).status).toBe(401);
    const next = await call('POST', '/api/guest');
    expect((await call('PATCH', '/api/me', { token: next.body.sessionToken, body: { nickname: 'Weg' } })).status).toBe(200);
  });

  it('lehnt den Aufruf von einer fremden Seite ab', async () => {
    const guest = await newGuest();
    const res = await call('DELETE', '/api/me', { token: guest.token, headers: { origin: 'https://evil.example' } });
    expect(res.status).toBe(403);
    expect((await call('GET', '/api/me', { token: guest.token })).status).toBe(200);
  });

  it('verweigert dem letzten Admin das Löschen mit einer übersetzten Meldung', async () => {
    const guest = await newGuest();
    await env.deps.db.query("UPDATE accounts SET is_admin = true, email = 'admin@example.com' WHERE id = $1", [guest.id]);
    const res = await call('DELETE', '/api/me', { token: guest.token, headers: { 'accept-language': 'en' } });
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({ code: 'invalid_state', message: expect.stringContaining('last admin') });
  });
});

describe('Betreiberangaben', () => {
  const operator = { name: 'Erika Muster', street: 'Hauptstr. 1', city: '12345 Musterstadt', country: '', email: 'quiz@example.org' };

  it('liefert null, solange die Instanz keinen Betreiber hat', async () => {
    expect((await call('GET', '/api/operator')).body).toEqual({ operator: null });
  });

  it('liefert die Angaben aus der Konfiguration, auch ohne Anmeldung', async () => {
    const configured = createApp({ services: env.services, corsOrigins: [], trustProxy: false, cookieSecure: false, operator });
    const res = await configured.request('/api/operator');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ operator });
  });

  it('liest sie aus OPERATOR_* und verlangt Name, Straße, Ort und E-Mail', () => {
    const vars = { OPERATOR_NAME: ' Erika Muster ', OPERATOR_STREET: 'Hauptstr. 1', OPERATOR_CITY: '12345 Musterstadt', OPERATOR_EMAIL: 'quiz@example.org' };
    expect(operatorFromEnv(vars)).toEqual(operator);
    expect(operatorFromEnv({ ...vars, OPERATOR_COUNTRY: 'Deutschland' })?.country).toBe('Deutschland');
    for (const key of Object.keys(vars)) expect(operatorFromEnv({ ...vars, [key]: '  ' })).toBeNull();
    expect(operatorFromEnv({})).toBeNull();
  });
});

describe('Benachrichtigungen über die API', () => {
  it('verlangt Anmeldung und nennt die Konfiguration', async () => {
    expect((await call('GET', '/api/notifications')).status).toBe(401);
    expect((await call('POST', '/api/push/subscriptions', { body: { channel: 'fcm', endpoint: 't' } })).status).toBe(401);
    expect((await call('GET', '/api/push/config')).body).toEqual({ webpush: null, fcm: false });
  });

  it('meldet Geräte an und ab und prüft Eingaben', async () => {
    const { token } = await newGuest();
    const sub = { channel: 'unifiedpush', endpoint: 'https://ntfy.example/up123' };
    expect((await call('POST', '/api/push/subscriptions', { token, body: sub })).status).toBe(201);
    expect((await call('POST', '/api/push/subscriptions', { token, body: { channel: 'unifiedpush', endpoint: 'https://127.0.0.1/x' } })).status).toBe(400);
    expect((await call('POST', '/api/push/subscriptions', { token, body: { channel: 'webpush', endpoint: 'https://x.example/y' } })).status).toBe(400);
    expect((await call('DELETE', '/api/push/subscriptions', { token, body: sub })).status).toBe(200);
  });

  describe('beim Abmelden', () => {
    const email = 'zwei-geraete@example.com';
    async function login(token?: string) {
      expect((await call('POST', '/api/auth/request', { token, body: { email } })).status).toBe(200);
      const res = await call('POST', '/api/auth/verify-code', { token, body: { email, code: lastLogin(env.mailer).code } });
      expect(res.status).toBe(200);
      return res.body.sessionToken as string;
    }
    async function register(token: string, body: { channel: string; endpoint: string; keys?: object }) {
      expect((await call('POST', '/api/push/subscriptions', { token, body })).status).toBe(201);
    }
    async function endpoints() {
      const { rows } = await env.deps.db.query<{ endpoint: string }>(
        `SELECT p.endpoint FROM push_subscriptions p JOIN accounts a ON a.id = p.account_id
          WHERE a.email = $1 ORDER BY p.endpoint`,
        [email],
      );
      return rows.map((r) => r.endpoint);
    }
    const fcm = { channel: 'fcm', endpoint: 'fcm-token-handy' };
    const webpush = { channel: 'webpush', endpoint: 'https://push.example/browser', keys: { p256dh: 'p', auth: 'a' } };

    it.each([
      ['FCM', fcm, webpush],
      ['Web-Push', webpush, fcm],
    ])('endet das Abo dieses Geräts (%s), das eines anderen Geräts bleibt', async (_, mine, other) => {
      const here = await login();
      const there = await login();
      await register(here, mine);
      await register(there, other);
      expect(await endpoints()).toHaveLength(2);

      expect((await call('POST', '/api/auth/logout', { token: here })).status).toBe(200);
      expect(await endpoints()).toEqual([other.endpoint]);
    });

    it('registriert erneutes Anmelden das Gerät wieder', async () => {
      const first = await login();
      await register(first, fcm);
      await call('POST', '/api/auth/logout', { token: first });
      expect(await endpoints()).toEqual([]);

      await register(await login(), fcm);
      expect(await endpoints()).toEqual([fcm.endpoint]);
    });

    it('zählt die Sitzung, die das Gerät zuletzt gemeldet hat', async () => {
      const guest = await newGuest();
      await register(guest.token, fcm);
      const token = await login(guest.token);
      await register(token, fcm);

      await call('POST', '/api/auth/logout', { token });
      expect(await endpoints()).toEqual([]);
    });

    it('lässt ein Abo stehen, das inzwischen eine neuere Sitzung gemeldet hat', async () => {
      const old = await login();
      await register(old, fcm);
      await register(await login(), fcm);

      await call('POST', '/api/auth/logout', { token: old });
      expect(await endpoints()).toEqual([fcm.endpoint]);
    });
  });

  it('liefert das Postfach seit der letzten ID', async () => {
    const a = await newGuest('Alice');
    const b = await newGuest('Bob');
    const created = await call('POST', '/api/games', { token: a.token, body: {} });
    expect(created.status).toBe(201);
    const join = await call('POST', `/api/invites/${created.body.inviteCode}/join`, { token: b.token });
    expect(join.status).toBeLessThan(300);
    // Ohne Notifier in den Test-Abhängigkeiten bleibt das Postfach leer, die Abfrage selbst funktioniert.
    const inbox = await call('GET', '/api/notifications?after=0', { token: a.token });
    expect(inbox.status).toBe(200);
    expect(inbox.body).toEqual({ items: [], latestId: 0 });
  });

  it('wertet den Postfach-Abruf nicht als Aktivität des Spielers', async () => {
    const { token, id } = await newGuest();
    const old = new Date('2000-01-01T00:00:00Z');
    await env.deps.db.query('UPDATE accounts SET last_seen_at = $2, last_active_at = $2 WHERE id = $1', [id, old]);
    const active = async () =>
      (await env.deps.db.query<{ t: Date }>('SELECT last_active_at AS t FROM accounts WHERE id = $1', [id])).rows[0]!.t.getTime();

    expect((await call('GET', '/api/notifications?after=0', { token })).status).toBe(200);
    expect(await active()).toBe(old.getTime());

    expect((await call('GET', '/api/games', { token })).status).toBe(200);
    expect(await active()).toBeGreaterThan(old.getTime());
  });

  it('hält die Abfrage mit wait offen und begrenzt die Wartezeit', async () => {
    const { token } = await newGuest();
    const started = Date.now();
    const res = await call('GET', '/api/notifications?after=0&wait=1', { token });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], latestId: 0 });
    expect(Date.now() - started).toBeGreaterThanOrEqual(900);
  });
});

describe('Android App Links', () => {
  const fingerprint = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0').toUpperCase()).join(':');

  it('liefert ohne Fingerabdruck eine leere Liste statt der Webseite', async () => {
    const res = await call('GET', '/.well-known/assetlinks.json');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('gibt beide App-Varianten für die Fingerabdrücke des Betreibers frei', async () => {
    const configured = createApp({ services: env.services, corsOrigins: [], trustProxy: false, cookieSecure: false, androidCertSha256: [fingerprint] });
    const res = await configured.request('/.well-known/assetlinks.json');
    expect(res.headers.get('content-type')).toContain('application/json');
    const body = (await res.json()) as { target: { package_name: string } }[];
    expect(body.map((e) => e.target.package_name)).toEqual(['de.openquiz.app', 'de.openquiz.app.play']);
    expect(body[0]).toEqual({
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: 'de.openquiz.app', sha256_cert_fingerprints: [fingerprint] },
    });
  });

  it('liest ANDROID_CERT_SHA256 und lehnt Tippfehler beim Start ab', () => {
    expect(certFingerprintsFromEnv({})).toEqual([]);
    expect(certFingerprintsFromEnv({ ANDROID_CERT_SHA256: ` ${fingerprint.toLowerCase()} , ${fingerprint}` })).toEqual([fingerprint, fingerprint]);
    expect(() => certFingerprintsFromEnv({ ANDROID_CERT_SHA256: 'AB:CD' })).toThrow('ANDROID_CERT_SHA256');
  });
});

describe('Clubs', () => {
  it('gründen, über den Link beitreten, herausfordern und ablehnen', async () => {
    const lena = await newGuest('Lena');
    const ben = await newGuest('Ben');
    await env.deps.db.query('UPDATE accounts SET email = $2 WHERE id = $1', [lena.id, 'lena@example.com']);

    const created = await call('POST', '/api/clubs', { token: lena.token, body: { name: 'Familie', language: 'de' } });
    expect(created.status).toBe(201);
    const clubId = created.body.clubId as string;
    const club = await call('GET', `/api/clubs/${clubId}`, { token: lena.token });
    const code = club.body.inviteCode as string;

    // Die Vorschau geht ohne Konto und verrät weder Mitglieder noch die Club-ID.
    expect((await call('GET', `/api/club-invites/${code}`)).body).toEqual({
      name: 'Familie', language: 'de', memberCount: 1, full: false, clubId: null,
    });
    expect((await call('POST', `/api/club-invites/${code}/join`, { token: ben.token })).body).toEqual({ clubId });
    expect((await call('GET', '/api/clubs', { token: ben.token })).body.clubs).toEqual([
      { id: clubId, name: 'Familie', language: 'de', memberCount: 2, weekRank: null, weekPoints: 0 },
    ]);

    const challenge = await call('POST', `/api/clubs/${clubId}/members/${ben.id}/game`, { token: lena.token });
    expect(challenge.status).toBe(201);
    const declined = await call('POST', `/api/games/${challenge.body.gameId}/rematch/decline`, { token: ben.token });
    expect(declined.body.status).toBe('cancelled');

    expect((await call('PATCH', `/api/clubs/${clubId}`, { token: ben.token, body: { name: 'Meins' } })).status).toBe(403);
    expect((await call('PATCH', `/api/clubs/${clubId}`, { token: lena.token, body: { name: 'x' } })).status).toBe(400);
    expect((await call('POST', `/api/clubs/${clubId}/link`, { token: lena.token })).status).toBe(200);
    expect((await call('GET', `/api/club-invites/${code}`)).status).toBe(404);
    expect((await call('DELETE', `/api/clubs/${clubId}/members/${ben.id}`, { token: ben.token })).status).toBe(200);
    expect((await call('GET', `/api/clubs/${clubId}`, { token: ben.token })).status).toBe(404);
    expect((await call('DELETE', `/api/clubs/${clubId}`, { token: lena.token })).status).toBe(200);
    expect((await call('GET', '/api/clubs', { token: lena.token })).body.clubs).toEqual([]);
  });
});

describe('Clubeinladungen', () => {
  it('Freund einladen, ablehnen in dem einen Club, annehmen in dem anderen', async () => {
    const lena = await newGuest('Lena');
    const ben = await newGuest('Ben');
    const db = env.deps.db;
    await db.query('UPDATE accounts SET email = $2 WHERE id = $1', [lena.id, 'lena@example.com']);
    await db.query('INSERT INTO friends (account_id, friend_id, created_at) VALUES ($1, $2, $3)', [lena.id, ben.id, env.clock.now]);
    const create = async (name: string) => {
      env.clock.advance(1000);
      return (await call('POST', '/api/clubs', { token: lena.token, body: { name, language: 'de' } })).body.clubId as string;
    };
    const family = await create('Familie');
    const office = await create('Büro');

    for (const clubId of [family, office]) {
      env.clock.advance(1000);
      expect((await call('POST', `/api/clubs/${clubId}/invitations`, { token: lena.token, body: { accountId: ben.id } })).status).toBe(200);
    }
    expect((await call('GET', `/api/friends/${ben.id}/clubs`, { token: lena.token })).body.clubs).toEqual([
      { id: family, name: 'Familie', state: 'invited' },
      { id: office, name: 'Büro', state: 'invited' },
    ]);

    const { invitations } = (await call('GET', '/api/club-invitations', { token: ben.token })).body;
    expect(invitations.map((i: any) => [i.club.name, i.inviter.nickname])).toEqual([['Familie', 'Lena'], ['Büro', 'Lena']]);

    expect((await call('POST', `/api/club-invitations/${invitations[0].id}/accept`, { token: ben.token })).body).toEqual({ clubId: family });
    expect((await call('POST', `/api/club-invitations/${invitations[1].id}/decline`, { token: ben.token })).status).toBe(200);
    expect((await call('GET', '/api/club-invitations', { token: ben.token })).body.invitations).toEqual([]);
    expect((await call('GET', `/api/friends/${ben.id}/clubs`, { token: lena.token })).body.clubs).toEqual([
      { id: family, name: 'Familie', state: 'member' },
      { id: office, name: 'Büro', state: 'invited' },
    ]);

    expect((await call('POST', `/api/club-invitations/${invitations[1].id}/accept`, { token: ben.token })).status).toBe(404);
    expect((await call('POST', `/api/clubs/${family}/invitations`, { token: lena.token, body: { accountId: 'kein-konto' } })).status).toBe(400);
    expect((await call('GET', '/api/club-invitations')).status).toBe(401);
  });

  it('gibt die Benachrichtigung nur an Apps, die sie kennen, und merkt sich die Version eines Geräts', async () => {
    const ben = await newGuest('Ben');
    const db = env.deps.db;
    await db.query("INSERT INTO notifications (account_id, kind, created_at) VALUES ($1, 'club_invitation', $2)", [ben.id, env.clock.now]);
    expect((await call('GET', '/api/notifications', { token: ben.token })).body.items).toEqual([]);
    expect((await call('GET', '/api/notifications?v=2', { token: ben.token })).body.items).toEqual([
      expect.objectContaining({ kind: 'club_invitation', gameId: null }),
    ]);

    expect((await call('POST', '/api/push/subscriptions', { token: ben.token, body: { channel: 'fcm', endpoint: 'token-1', version: 2 } })).status).toBe(201);
    expect((await db.query('SELECT client_version FROM push_subscriptions')).rows).toEqual([{ client_version: 2 }]);
  });
});

describe('Langsame Anfragen', () => {
  const slowApp = (slowRequestMs: number) => {
    const seen: { method: string; route: string; status: number; ms: number }[] = [];
    const a = createApp({
      services: env.services,
      corsOrigins: [],
      trustProxy: false,
      cookieSecure: false,
      slowRequestMs,
      onSlowRequest: (r) => seen.push(r),
    });
    return { a, seen };
  };

  it('meldet die Anfrage mit Routenmuster statt konkretem Pfad', async () => {
    const { a, seen } = slowApp(0);
    const res = await a.request('/api/invites/geheimer-code-123');
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ method: 'GET', route: '/api/invites/:code', status: res.status });
    expect(JSON.stringify(seen)).not.toContain('geheimer-code-123');
  });

  it('meldet auch Anfragen, die mit einem Fehler enden, und unbekannte Pfade ohne deren Wortlaut', async () => {
    const { a, seen } = slowApp(0);
    await a.request('/api/me');
    await a.request('/api/gibt-es-nicht');
    expect(seen.map((r) => [r.status, r.route])).toEqual([[401, '/api/me'], [404, '/api/*']]);
  });

  it('schweigt unter der Schwelle', async () => {
    const { a, seen } = slowApp(60_000);
    await a.request('/api/health');
    expect(seen).toEqual([]);
  });
});
