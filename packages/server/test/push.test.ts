import { createECDH, generateKeyPairSync, randomBytes } from 'node:crypto';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  PushError,
  addSubscription,
  createFcmSender,
  createNotifier,
  createUnifiedPushSender,
  createWebPushSender,
  generateVapidKeys,
  isPrivateAddress,
  listNotifications,
  waitForNotifications,
  listSubscriptions,
  parseServiceAccount,
  postSafe,
  purgeNotifications,
  removeSubscription,
  signServiceAccountJwt,
  validateEndpointUrl,
  type ChannelSender,
  type PushPayload,
  type Subscription,
} from '../src/push';
import { createFriendGame, joinFriendGame, type GameDeps } from '../src/games';
import { createTestEnv, makeAccount, seedQuestions, type TestEnv } from './helpers';

let env: TestEnv;
beforeEach(async () => {
  env = await createTestEnv();
});

const payload: PushPayload = { kind: 'your_turn', gameId: 'g1', name: 'Alice', url: '/game/g1', title: 'Du bist dran', body: 'Alice hat gespielt.' };
const sub = (over: Partial<Subscription> = {}): Subscription => ({ id: 's1', accountId: 'a', channel: 'unifiedpush', endpoint: 'https://push.example/up/abc', keys: null, clientVersion: 1, ...over });

describe('Netzwerk-Schutz', () => {
  it.each([
    '127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1',
    '::1', '::', 'fe80::1', 'fd12:3456::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1',
    // Dieselben IPv4-Ziele in Hex-Form (so schreibt sie der URL-Parser), über NAT64 und 6to4 verpackt
    '::ffff:7f00:1', '::ffff:a00:1', '64:ff9b::7f00:1', '64:ff9b::a9fe:a9fe', '2002:7f00:1::', '2002:c0a8:101::1',
    // Außerhalb von Global Unicast (2000::/3) oder Tunnel: nie ein öffentlicher Push-Dienst
    '0:0:0:0:0:0:0:1', '::127.0.0.1', '::ffff:0:7f00:1', '64:ff9b:1::a00:1', '100::1', 'fec0::1', 'ff02::1', '2001::1', 'fe80::1%eth0',
  ])('erkennt %s als privat', (addr) => expect(isPrivateAddress(addr)).toBe(true));

  it.each(['8.8.8.8', '93.184.216.34', '172.32.0.1', '2606:4700:4700::1111', '::ffff:8.8.8.8', '::ffff:808:808', '64:ff9b::808:808', '2002:808:808::1', '2a00:1450:4001:82a::200a'])('lässt %s zu', (addr) =>
    expect(isPrivateAddress(addr)).toBe(false));

  it('prüft Endpunkt-Adressen', () => {
    expect(validateEndpointUrl('https://ntfy.example/abc').hostname).toBe('ntfy.example');
    for (const bad of ['http://ntfy.example/x', 'ftp://x.example', 'nicht-url', 'https://user:pw@x.example/', 'https://127.0.0.1/x', 'https://[::1]/x', 'https://[::ffff:127.0.0.1]/x', 'https://[64:ff9b::a9fe:a9fe]/x', `https://x.example/${'a'.repeat(1100)}`]) {
      expect(() => validateEndpointUrl(bad), bad).toThrow();
    }
    // Im eigenen Netz (Selbsthosting) können private Ziele erlaubt werden.
    expect(validateEndpointUrl('http://192.168.1.5:8080/x', { allowPrivate: true }).port).toBe('8080');
    expect(() => validateEndpointUrl('http://ntfy.example/x')).toThrow();
  });

  describe('Verbindungsaufbau', () => {
    let server: http.Server;
    let received: { body: string; headers: http.IncomingHttpHeaders }[];
    let status = 200;
    let url: URL;

    beforeEach(async () => {
      received = [];
      status = 200;
      server = http.createServer((req, res) => {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          received.push({ body, headers: req.headers });
          res.statusCode = status;
          res.end('ok');
        });
      });
      await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
      url = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`);
    });
    afterEach(() => new Promise<void>((r) => server.close(() => r())));

    it('verweigert Ziele im lokalen Netz, ohne die Anfrage zu senden', async () => {
      await expect(postSafe(url, '{}', {}, { allowPrivate: false })).rejects.toThrow();
      expect(received).toHaveLength(0);
      // localhost löst auf Loopback auf: ebenfalls gesperrt.
      const viaName = new URL(url.href.replace('127.0.0.1', 'localhost'));
      await expect(postSafe(viaName, '{}', {})).rejects.toMatchObject({ code: 'EBLOCKED' });
      expect(received).toHaveLength(0);
    });

    it('sendet an private Ziele nur, wenn der Betreiber es erlaubt', async () => {
      const res = await postSafe(url, '{"a":1}', { 'content-type': 'application/json' }, { allowPrivate: true });
      expect(res.status).toBe(200);
      expect(received[0]!.body).toBe('{"a":1}');
    });

    it('bricht eine endlose Antwort ab, sobald der Status da ist', async () => {
      let closed!: () => void;
      const connectionClosed = new Promise<void>((r) => (closed = r));
      server.removeAllListeners('request');
      server.on('request', (_req, res) => {
        res.writeHead(200);
        const timer = setInterval(() => res.write('x'.repeat(1024)), 5);
        res.on('close', () => {
          clearInterval(timer);
          closed();
        });
      });
      expect((await postSafe(url, '{}', {}, { allowPrivate: true })).status).toBe(200);
      await connectionClosed;
    });

    it('hält eine Gesamtfrist ein, auch wenn die Antwort tröpfelt', async () => {
      // Jedes Byte setzt das Leerlauf-Zeitlimit zurück, die Kopfzeilen werden so nie fertig.
      const sockets = new Set<net.Socket>();
      const slow = net.createServer((socket) => {
        sockets.add(socket);
        socket.on('error', () => {});
        socket.write('HTTP/1.1 200 OK\r\nX-Slow: ');
        const timer = setInterval(() => socket.write('a'), 20);
        socket.on('close', () => clearInterval(timer));
      });
      await new Promise<void>((r) => slow.listen(0, '127.0.0.1', r));
      const slowUrl = new URL(`http://127.0.0.1:${(slow.address() as AddressInfo).port}/`);
      try {
        await expect(postSafe(slowUrl, '{}', {}, { allowPrivate: true, timeoutMs: 200 })).rejects.toThrow('Zeitüberschreitung');
      } finally {
        for (const s of sockets) s.destroy();
        await new Promise<void>((r) => slow.close(() => r()));
      }
    }, 2000);

    it('Web-Push sendet verschlüsselt und wertet nur den Status aus', async () => {
      const ecdh = createECDH('prime256v1');
      const keys = { p256dh: ecdh.generateKeys().toString('base64url'), auth: randomBytes(16).toString('base64url') };
      const send = createWebPushSender({ ...generateVapidKeys(), subject: 'mailto:test@example.org' }, { allowPrivate: true });
      const target = sub({ channel: 'webpush', endpoint: url.href, keys });

      expect(await send(target, payload)).toBe('ok');
      expect(received[0]!.headers['content-encoding']).toBe('aes128gcm');
      expect(received[0]!.headers.authorization).toMatch(/^vapid /);
      expect(received[0]!.body).not.toContain('Alice');
      status = 410;
      expect(await send(target, payload)).toBe('gone');
      status = 500;
      expect(await send(target, payload)).toBe('error');
    });

    it('UnifiedPush-Sender schickt nur Art und Partie, keinen Namen', async () => {
      const send = createUnifiedPushSender({ allowPrivate: true });
      expect(await send(sub({ endpoint: url.href }), payload)).toBe('ok');
      const body = JSON.parse(received[0]!.body);
      expect(body).toEqual({ k: 'your_turn', g: 'g1', t: 'OpenQuiz', b: 'Du bist dran' });
      expect(received[0]!.body).not.toContain('Alice');
    });

    it('UnifiedPush meldet ungültige Abos und Fehler unterschiedlich', async () => {
      const send = createUnifiedPushSender({ allowPrivate: true });
      status = 410;
      expect(await send(sub({ endpoint: url.href }), payload)).toBe('gone');
      status = 404;
      expect(await send(sub({ endpoint: url.href }), payload)).toBe('gone');
      status = 500;
      expect(await send(sub({ endpoint: url.href }), payload)).toBe('error');
      expect(await createUnifiedPushSender()(sub({ endpoint: url.href }), payload)).toBe('error'); // privat ohne Erlaubnis
    });
  });
});

describe('Web-Push', () => {
  const vapid = { ...generateVapidKeys(), subject: 'mailto:test@example.org' };
  it('liefert gültige Schlüssel und lehnt unbrauchbare Abos ab', async () => {
    expect(vapid.publicKey.length).toBeGreaterThan(60);
    const send = createWebPushSender(vapid);
    expect(await send(sub({ channel: 'webpush', keys: null }), payload)).toBe('gone');
    expect(await send(sub({ channel: 'webpush', endpoint: 'https://127.0.0.1/x', keys: { p256dh: 'a', auth: 'b' } }), payload)).toBe('error');
  });
});

describe('FCM', () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const sa = { project_id: 'proj', client_email: 'svc@proj.iam.gserviceaccount.com', private_key: privateKey };

  it('liest das Dienstkonto und prüft Pflichtfelder', () => {
    expect(parseServiceAccount(JSON.stringify(sa)).project_id).toBe('proj');
    expect(() => parseServiceAccount('{"project_id":"x"}')).toThrow('unvollständig');
  });

  it('signiert ein JWT mit den erwarteten Angaben', () => {
    const jwt = signServiceAccountJwt(sa, 1_000);
    const [h, c, s] = jwt.split('.');
    expect(JSON.parse(Buffer.from(h!, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(JSON.parse(Buffer.from(c!, 'base64url').toString())).toMatchObject({ iss: sa.client_email, iat: 1000, exp: 4600, aud: 'https://oauth2.googleapis.com/token' });
    expect(s!.length).toBeGreaterThan(100);
  });

  function fakeFetch(handler: (url: string, init: RequestInit) => { status: number; body: unknown }) {
    const calls: { url: string; init: RequestInit }[] = [];
    const fn = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const r = handler(url, init);
      return new Response(typeof r.body === 'string' ? r.body : JSON.stringify(r.body), { status: r.status });
    }) as unknown as typeof fetch;
    return { fn, calls };
  }

  it('holt ein Zugriffstoken einmal und sendet nur Datennachrichten', async () => {
    const { fn, calls } = fakeFetch((url) =>
      url.includes('oauth2') ? { status: 200, body: { access_token: 'tok', expires_in: 3600 } } : { status: 200, body: { name: 'm1' } },
    );
    const send = createFcmSender({ serviceAccount: sa, fetch: fn, now: () => 1_000_000 });
    expect(await send(sub({ channel: 'fcm', endpoint: 'device-token' }), payload)).toBe('ok');
    expect(await send(sub({ channel: 'fcm', endpoint: 'device-token' }), payload)).toBe('ok');
    expect(calls.filter((c) => c.url.includes('oauth2'))).toHaveLength(1); // Token wiederverwendet
    const msg = calls.find((c) => c.url.includes('messages:send'))!;
    expect(msg.url).toBe('https://fcm.googleapis.com/v1/projects/proj/messages:send');
    expect((msg.init.headers as Record<string, string>).authorization).toBe('Bearer tok');
    const body = JSON.parse(msg.init.body as string);
    expect(body.message).toMatchObject({ token: 'device-token', data: { k: 'your_turn', g: 'g1', n: 'Alice' } });
    expect(body.message.notification).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain('hat gespielt'); // außer dem Spitznamen kein Klartext bei Google
  });

  it('erkennt ungültige Tokens und Fehler', async () => {
    let result = { status: 404, body: '{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}' } as { status: number; body: unknown };
    const { fn } = fakeFetch((url) => (url.includes('oauth2') ? { status: 200, body: { access_token: 't', expires_in: 3600 } } : result));
    const send = createFcmSender({ serviceAccount: sa, fetch: fn });
    expect(await send(sub({ channel: 'fcm' }), payload)).toBe('gone');
    result = { status: 500, body: 'boom' };
    expect(await send(sub({ channel: 'fcm' }), payload)).toBe('error');
  });

  it('gibt bei fehlgeschlagener Anmeldung "error" zurück', async () => {
    const { fn } = fakeFetch(() => ({ status: 401, body: 'nope' }));
    expect(await createFcmSender({ serviceAccount: sa, fetch: fn })(sub({ channel: 'fcm' }), payload)).toBe('error');
  });
});

describe('Abos', () => {
  const now = () => env.clock.now;
  const up = (n: number) => ({ channel: 'unifiedpush' as const, endpoint: `https://push.example/up/${n}` });

  it('speichert Abos je Kanal und prüft die Eingabe', async () => {
    const a = await makeAccount(env.deps.db);
    await addSubscription(env.deps.db, a, up(1), now());
    await addSubscription(env.deps.db, a, { channel: 'fcm', endpoint: 'token-123' }, now());
    await addSubscription(env.deps.db, a, { channel: 'webpush', endpoint: 'https://fcm.googleapis.com/wp/abc', keys: { p256dh: 'k', auth: 'a' } }, now());
    expect((await listSubscriptions(env.deps.db, a)).map((s) => s.channel).sort()).toEqual(['fcm', 'unifiedpush', 'webpush']);

    await expect(addSubscription(env.deps.db, a, { channel: 'webpush', endpoint: 'https://x.example/y' }, now())).rejects.toBeInstanceOf(PushError);
    await expect(addSubscription(env.deps.db, a, { channel: 'unifiedpush', endpoint: 'http://127.0.0.1/x' }, now())).rejects.toBeInstanceOf(PushError);
    await expect(addSubscription(env.deps.db, a, { channel: 'bogus' as never, endpoint: 'x' }, now())).rejects.toBeInstanceOf(PushError);
    await expect(addSubscription(env.deps.db, a, { channel: 'fcm', endpoint: '' }, now())).rejects.toBeInstanceOf(PushError);
  });

  it('lässt private UnifiedPush-Ziele nur mit Erlaubnis des Betreibers zu', async () => {
    const a = await makeAccount(env.deps.db);
    const lan = { channel: 'unifiedpush' as const, endpoint: 'http://192.168.1.5/up' };
    await expect(addSubscription(env.deps.db, a, lan, now())).rejects.toBeInstanceOf(PushError);
    await addSubscription(env.deps.db, a, lan, now(), { allowPrivate: true });
  });

  it('ordnet ein Gerät beim erneuten Anmelden dem neuen Konto zu und ist idempotent', async () => {
    const a = await makeAccount(env.deps.db);
    const b = await makeAccount(env.deps.db);
    await addSubscription(env.deps.db, a, up(1), now());
    await addSubscription(env.deps.db, a, up(1), now());
    expect(await listSubscriptions(env.deps.db, a)).toHaveLength(1);
    await addSubscription(env.deps.db, b, up(1), now());
    expect(await listSubscriptions(env.deps.db, a)).toHaveLength(0);
    expect(await listSubscriptions(env.deps.db, b)).toHaveLength(1);
  });

  it('begrenzt die Zahl der Geräte und entfernt Abos', async () => {
    const a = await makeAccount(env.deps.db);
    for (let i = 0; i < 10; i++) await addSubscription(env.deps.db, a, up(i), now());
    await expect(addSubscription(env.deps.db, a, up(99), now())).rejects.toMatchObject({ code: 'limit_reached' });
    await addSubscription(env.deps.db, a, up(3), now()); // bestehendes Gerät aktualisieren geht weiter
    await removeSubscription(env.deps.db, a, 'unifiedpush', up(3).endpoint);
    expect(await listSubscriptions(env.deps.db, a)).toHaveLength(9);
  });
});

describe('Benachrichtigungsdienst', () => {
  async function setup() {
    const a = await makeAccount(env.deps.db, { nickname: 'Alice' });
    const b = await makeAccount(env.deps.db, { nickname: 'Bob' });
    await seedQuestions(env.deps.db);
    const sent: { channel: string; endpoint: string; payload: PushPayload }[] = [];
    const sender = (channel: string, result: 'ok' | 'gone' | 'error' = 'ok'): ChannelSender => async (s, p) => {
      sent.push({ channel, endpoint: s.endpoint, payload: p });
      return result;
    };
    return { a, b, sent, sender };
  }

  it('nimmt die Erinnerung an Abwesende ins Postfach und nennt den Gegner', async () => {
    const { a, b, sent, sender } = await setup();
    const g: GameDeps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
    const { inviteCode } = await createFriendGame(g, a);
    const { gameId } = await joinFriendGame(g, inviteCode, b);
    await addSubscription(env.deps.db, a, { channel: 'fcm', endpoint: 'tok' }, env.clock.now);
    const notifier = createNotifier({ db: env.deps.db, now: env.deps.now, senders: { fcm: sender('fcm') } });

    await notifier.notify({ accountId: a, gameId, kind: 'idle' });
    await notifier.settled();
    expect(sent[0]!.payload).toMatchObject({ title: 'Lange nicht gesehen', body: 'Du bist in deiner Partie gegen Bob am Zug.' });
    expect((await listNotifications(env.deps.db, a, 0)).items).toEqual([expect.objectContaining({ kind: 'idle', gameId })]);
  });

  it('nennt in der letzten Warnung die verbleibende Zeit', async () => {
    const { a, b, sent, sender } = await setup();
    const g: GameDeps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
    const { inviteCode } = await createFriendGame(g, a);
    const { gameId } = await joinFriendGame(g, inviteCode, b);
    await addSubscription(env.deps.db, a, { channel: 'fcm', endpoint: 'tok' }, env.clock.now);
    const notifier = createNotifier({ db: env.deps.db, now: env.deps.now, senders: { fcm: sender('fcm') } });

    await notifier.notify({ accountId: a, gameId, kind: 'last_call' });
    await notifier.settled();
    expect(sent[0]!.payload).toMatchObject({ title: 'Letzte Chance', body: 'Dir bleiben weniger als 4 Stunden für deinen Zug gegen Bob.' });
    expect((await listNotifications(env.deps.db, a, 0)).items).toEqual([expect.objectContaining({ kind: 'last_call', gameId })]);
  });

  it('nennt in der Serien-Warnung die Länge der Serie und den Gegner, in der Sprache der Partie', async () => {
    const { a, b, sent, sender } = await setup();
    await env.deps.db.query('UPDATE accounts SET streak_days = 16 WHERE id = $1', [a]);
    const g: GameDeps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
    const { inviteCode } = await createFriendGame(g, a);
    const { gameId } = await joinFriendGame(g, inviteCode, b);
    await addSubscription(env.deps.db, a, { channel: 'fcm', endpoint: 'tok' }, env.clock.now);
    const notifier = createNotifier({ db: env.deps.db, now: env.deps.now, senders: { fcm: sender('fcm') } });

    await notifier.notify({ accountId: a, gameId, kind: 'streak' });
    // Zugestellt wird im Hintergrund; erst danach die Sprache wechseln.
    await notifier.settled();
    await env.deps.db.query("UPDATE games SET language = 'en'");
    await notifier.notify({ accountId: a, gameId, kind: 'streak' });
    await notifier.settled();
    expect(sent.map((s) => [s.payload.title, s.payload.body])).toEqual([
      ['Deine Serie wartet', '16 Tage in Folge. Du bist gegen Bob am Zug.'],
      ['Your streak is waiting', '16 days in a row. It is your turn against Bob.'],
    ]);
  });

  it('legt zuerst ein Postfach-Eintrag an und stellt dann an alle Geräte zu', async () => {
    const { a, b, sent, sender } = await setup();
    const { gameId } = await (async () => {
      const g: GameDeps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
      const { inviteCode } = await createFriendGame(g, a);
      return joinFriendGame(g, inviteCode, b);
    })();
    await addSubscription(env.deps.db, a, { channel: 'unifiedpush', endpoint: 'https://push.example/up/1' }, env.clock.now);
    await addSubscription(env.deps.db, a, { channel: 'fcm', endpoint: 'tok' }, env.clock.now);
    const notifier = createNotifier({ db: env.deps.db, now: env.deps.now, senders: { unifiedpush: sender('up'), fcm: sender('fcm') } });

    await notifier.notify({ accountId: a, gameId, kind: 'your_turn' });
    await notifier.settled();
    expect(sent.map((s) => s.channel).sort()).toEqual(['fcm', 'up']);
    expect(sent[0]!.payload).toMatchObject({ kind: 'your_turn', url: `/game/${gameId}`, title: 'Du bist dran', body: 'Bob hat gespielt.' });
    const inbox = await listNotifications(env.deps.db, a, 0);
    // Die Android-App baut ihren Text selbst und braucht dafür den Namen, per FCM wie beim Abruf des Postfachs.
    expect(inbox.items).toEqual([expect.objectContaining({ kind: 'your_turn', gameId, name: 'Bob' })]);
    expect(inbox.latestId).toBe(inbox.items[0]!.id);
    expect(sent.map((s) => s.payload.name)).toEqual(['Bob', 'Bob']);
    // Jeder sieht den jeweils anderen.
    await notifier.notify({ accountId: b, gameId, kind: 'your_turn' });
    expect((await listNotifications(env.deps.db, b, 0)).items[0]!.name).toBe('Alice');
  });

  it('stellt ohne Abo nur ins Postfach, auch bei nicht eingerichtetem Kanal', async () => {
    const { a, sent } = await setup();
    const notifier = createNotifier({ db: env.deps.db, senders: {} });
    await notifier.notify({ accountId: a, gameId: '00000000-0000-0000-0000-000000000000', kind: 'reminder' }).catch(() => {});
    await notifier.settled();
    expect(sent).toHaveLength(0);
  });

  it('wartet nicht auf die Zustellung an die Geräte', async () => {
    const { a, b } = await setup();
    const g: GameDeps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
    const { inviteCode } = await createFriendGame(g, a);
    const { gameId } = await joinFriendGame(g, inviteCode, b);
    await addSubscription(env.deps.db, a, { channel: 'fcm', endpoint: 'tok' }, env.clock.now);
    let release!: () => void;
    const slow = new Promise<void>((resolve) => (release = resolve));
    let delivered = false;
    const notifier = createNotifier({
      db: env.deps.db,
      senders: { fcm: async () => { await slow; delivered = true; return 'ok'; } },
    });

    await notifier.notify({ accountId: a, gameId, kind: 'your_turn' });
    expect(delivered).toBe(false);
    expect((await listNotifications(env.deps.db, a, 0)).items).toHaveLength(1);
    release();
    await notifier.settled();
    expect(delivered).toBe(true);
  });

  it('Long-Polling: wartet auf neue Einträge und kehrt dann sofort zurück', async () => {
    const { a, b } = await setup();
    const g: GameDeps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
    const { inviteCode } = await createFriendGame(g, a);
    const { gameId } = await joinFriendGame(g, inviteCode, b);
    const notifier = createNotifier({ db: env.deps.db, now: env.deps.now, senders: {} });

    const started = Date.now();
    const waiting = waitForNotifications(env.deps.db, a, 0, { waitMs: 5000, pollMs: 20 });
    await new Promise((r) => setTimeout(r, 60));
    await notifier.notify({ accountId: a, gameId, kind: 'your_turn' });
    const result = await waiting;
    expect(result.items).toEqual([expect.objectContaining({ kind: 'your_turn', gameId })]);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('Long-Polling: liefert nach Ablauf der Wartezeit leer und bricht bei getrennter Verbindung ab', async () => {
    const { a } = await setup();
    expect(await waitForNotifications(env.deps.db, a, 0, { waitMs: 80, pollMs: 20 })).toEqual({ items: [], latestId: 0 });

    const controller = new AbortController();
    const started = Date.now();
    const waiting = waitForNotifications(env.deps.db, a, 0, { waitMs: 5000, pollMs: 1000, signal: controller.signal });
    setTimeout(() => controller.abort(), 30);
    expect(await waiting).toEqual({ items: [], latestId: 0 });
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('meldet Fehler vor dem Senden, statt sie zu verschlucken', async () => {
    const { a, b } = await setup();
    const g: GameDeps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
    const { inviteCode } = await createFriendGame(g, a);
    const { gameId } = await joinFriendGame(g, inviteCode, b);
    const errors: unknown[] = [];
    const db = { ...env.deps.db, query: env.deps.db.query.bind(env.deps.db) };
    const notifier = createNotifier({ db, senders: {}, onError: (e) => errors.push(e) });
    db.query = (async (sql: string, params?: unknown[]) => {
      if (sql.includes('push_subscriptions')) throw new Error('DB weg');
      return env.deps.db.query(sql, params);
    }) as typeof db.query;
    await notifier.notify({ accountId: a, gameId, kind: 'reminder' });
    await notifier.settled();
    expect(errors).toEqual([expect.objectContaining({ message: 'DB weg' })]);
  });

  it('löscht ungültige Abos und übersteht Fehler einzelner Kanäle', async () => {
    const { a, b, sender } = await setup();
    const g: GameDeps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
    const { inviteCode } = await createFriendGame(g, a);
    const { gameId } = await joinFriendGame(g, inviteCode, b);
    await addSubscription(env.deps.db, a, { channel: 'unifiedpush', endpoint: 'https://push.example/up/dead' }, env.clock.now);
    await addSubscription(env.deps.db, a, { channel: 'fcm', endpoint: 'tok' }, env.clock.now);
    const errors: unknown[] = [];
    const notifier = createNotifier({
      db: env.deps.db,
      senders: { unifiedpush: sender('up', 'gone'), fcm: async () => { throw new Error('kaputt'); } },
      onError: (e) => errors.push(e),
    });
    await expect(notifier.notify({ accountId: a, gameId, kind: 'your_turn' })).resolves.toBeUndefined();
    await notifier.settled();
    const left = await listSubscriptions(env.deps.db, a);
    expect(left.map((s) => s.channel)).toEqual(['fcm']); // tot entfernt, fehlerhafter bleibt
    expect(errors).toHaveLength(1);
  });

  it('wird vom Spiel genutzt: Zug und Ende landen im Postfach', async () => {
    const { a, b, sent, sender } = await setup();
    await addSubscription(env.deps.db, a, { channel: 'unifiedpush', endpoint: 'https://push.example/up/1' }, env.clock.now);
    const notifier = createNotifier({ db: env.deps.db, now: env.deps.now, senders: { unifiedpush: sender('up') } });
    const g: GameDeps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng, notifier };
    const { inviteCode } = await createFriendGame(g, a);
    const { gameId } = await joinFriendGame(g, inviteCode, b);
    const { chooseCategory, forfeitGame, getGame, startQuestion, submitAnswer } = await import('../src/games');
    // Der Beitretende beginnt; nach seiner Runde ist der Einladende dran.
    await chooseCategory(g, gameId, b, (await getGame(g, gameId, b)).view!.rounds[0]!.categoryChoices[0]!);
    for (let i = 0; i < 3; i++) {
      await startQuestion(g, gameId, b);
      await submitAnswer(g, gameId, b, 0);
    }
    await forfeitGame(g, gameId, b);
    await notifier.settled();
    const kinds = (await listNotifications(env.deps.db, a, 0)).items.map((i) => i.kind);
    expect(kinds).toEqual(['your_turn', 'game_finished']);
    expect(sent.map((s) => s.payload.kind)).toEqual(['your_turn', 'game_finished']);
    expect(sent[0]!.payload.body).toContain('Bob');
    expect(sent[1]!.payload.body).toBe('Gewonnen oder verloren? Sieh dir das Ergebnis gegen Bob an.');
  });

  it('fragt beim frühen Verfall nicht nach Sieg oder Niederlage', async () => {
    const { a, b, sent, sender } = await setup();
    await addSubscription(env.deps.db, a, { channel: 'unifiedpush', endpoint: 'https://push.example/up/1' }, env.clock.now);
    const notifier = createNotifier({ db: env.deps.db, senders: { unifiedpush: sender('up') } });
    const { rows } = await env.deps.db.query("INSERT INTO games (mode, status, lapsed, player0_id, player1_id) VALUES ('friend','cancelled',true,$1,$2) RETURNING id", [a, b]);
    await notifier.notify({ accountId: a, gameId: rows[0]!.id as string, kind: 'game_finished' });
    await notifier.settled();
    expect(sent[0]!.payload.body).toBe('Deine Partie gegen Bob ist verfallen.');
  });
});

describe('Postfach', () => {
  it('liefert nur Neues seit der letzten ID und räumt Altes auf', async () => {
    const a = await makeAccount(env.deps.db);
    const other = await makeAccount(env.deps.db);
    const notifier = createNotifier({ db: env.deps.db, now: env.deps.now, senders: {} });
    const { rows } = await env.deps.db.query("INSERT INTO games (mode, status, player0_id, player1_id, state) VALUES ('friend','active',$1,$2,'{}'::jsonb) RETURNING id", [a, other]);
    const gameId = rows[0]!.id as string;
    await notifier.notify({ accountId: a, gameId, kind: 'your_turn' });
    env.clock.advance(60_000);
    await notifier.notify({ accountId: a, gameId, kind: 'reminder' });
    await notifier.notify({ accountId: other, gameId, kind: 'your_turn' });

    const all = await listNotifications(env.deps.db, a, 0);
    expect(all.items.map((i) => i.kind)).toEqual(['your_turn', 'reminder']);
    const fresh = await listNotifications(env.deps.db, a, all.items[0]!.id);
    expect(fresh.items.map((i) => i.kind)).toEqual(['reminder']);
    expect((await listNotifications(env.deps.db, a, all.latestId)).items).toEqual([]);

    env.clock.advance(15 * 86_400_000);
    expect(await purgeNotifications(env.deps.db, new Date(env.clock.now.getTime() - 14 * 86_400_000))).toBe(3);
  });
});
