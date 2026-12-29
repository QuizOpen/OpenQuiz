import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { routePath } from 'hono/route';
import { z, ZodError } from 'zod';
import { assetLinks } from './app-links';
import { pickLanguage } from './i18n';
import { MAX_REPORT_COMMENT, QUESTION_TYPES_PARAM, REPORT_REASONS, STREAK, avatarOf, parseQuestionTypes, dayKey, formatAvatar, levelProgress, permissionsOf, streakStatus, streakWeek } from '@openquiz/core';
import {
  AuthError,
  DomainError,
  GameError,
  renderMessage,
  type Message,
  cancelWaitingGame,
  changeAvatar,
  markLevelSeen,
  changeNickname,
  chooseCategory,
  createFriendGame,
  createGuest,
  deleteAccount,
  deleteSession,
  findRandomOpponent,
  forfeitGame,
  startQuestion,
  startRematch,
  declineRematch,
  getGame,
  getInvite,
  getInviteLink,
  getSessionAccount,
  joinFriendGame,
  leaveQueue,
  listGames,
  markResultSeen,
  pollMatch,
  redeemCode,
  redeemLink,
  requestLogin,
  submitAnswer,
  type Account,
  type Services,
  QUESTION_STATUSES,
  blockAccount,
  unblockAccount,
  addFriend,
  challengeFriend,
  acceptClubInvitation,
  declineClubInvitation,
  inviteToClub,
  listClubInvitations,
  listInvitableClubs,
  listFriends,
  removeFriend,
  challengeClubMember,
  createClub,
  dissolveClub,
  getClub,
  getClubInvite,
  joinClub,
  listClubs,
  removeClubMember,
  renameClub,
  renewClubLink,
  listCategories,
  addSubscription,
  removeSubscription,
  removeSessionSubscriptions,
  listNotifications,
  waitForNotifications,
  getPlayerStats,
  setStreakWarning,
  ADMIN_QUESTION_ONLY,
  ADMIN_QUESTION_SORTS,
  adminDeleteAccount,
  adminEditQuestion,
  adminListAccounts,
  adminListQuestions,
  adminResolveOwnCorrection,
  countReviewTasks,
  adminQuestionStats,
  adminStatsOverview,
  adminSetQuestionStatus,
  decideContribution,
  getReviewQueue,
  getRoleInfo,
  getRoundReview,
  listMyContributions,
  submitCorrection,
  releaseLockedQuestion,
  reportQuestion,
  setAdminFlag,
  setReviewerFlag,
  submitQuestion,
} from '@openquiz/server';

import type { Operator } from './operator';

/** Eine Anfrage, die länger dauerte als `slowRequestMs`. `route` ist das Muster (`/api/games/:id/answer`), nie der konkrete Pfad. */
export interface SlowRequest {
  method: string;
  route: string;
  status: number;
  ms: number;
}

export interface ApiContext {
  /** Alle Module der Instanz (`createServices`); Uhr und Zeitzone kommen nur von dort. */
  services: Services;
  /** Erlaubte Ursprünge für CORS (Web-Client und App). */
  corsOrigins: string[];
  /** Hinter einem Reverse-Proxy: Client-IP aus X-Forwarded-For lesen. */
  trustProxy: boolean;
  cookieSecure: boolean;
  /** Angaben für Impressum und Datenschutzerklärung (OPERATOR_* in der .env); ohne Angabe liefert die API `null`. */
  operator?: Operator | null;
  /** SHA-256-Fingerabdrücke der Signaturzertifikate der App (ANDROID_CERT_SHA256); ohne Angabe verifiziert Android keine App Links. */
  androidCertSha256?: string[];
  /** Push-Einstellungen des Betreibers; ohne Angabe sind nur Postfach-Abfragen (Polling) möglich. */
  push?: { vapidPublicKey?: string | null; fcmEnabled?: boolean; allowPrivateEndpoints?: boolean };
  /** Wird für jede Anfrage gerufen, die `slowRequestMs` (Standard 2000) oder länger dauerte. */
  onSlowRequest?: (request: SlowRequest) => void;
  slowRequestMs?: number;
}

export const SESSION_COOKIE = 'oq_session';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
/** Weit über der größten echten Anfrage (eine Frage mit Antworten sind wenige KB). */
const MAX_BODY_BYTES = 64 * 1024;

type Env = { Variables: { account: Account | null; token: string | null; questionTypes: string[] } };

/** Serie, wie sie heute gilt, in den Feldern der Kontosicht. */
function streak(a: Account, today: string) {
  const state = { streakDays: a.streakDays, lastPlayedOn: a.lastPlayedOn, shields: a.streakShields, bridged: a.streakBridged };
  const s = streakStatus(state, today);
  return {
    streakDays: s.streakDays,
    streakShields: s.shields,
    /** Serientage bis zum nächsten Schutztag; `null`, wenn der Vorrat voll ist. */
    nextShieldIn: s.shields >= STREAK.maxShields ? null : STREAK.daysPerShield - (s.streakDays % STREAK.daysPerShield),
    longestStreak: a.longestStreak,
    streakWeek: streakWeek(state, today),
    streakWarning: a.streakWarning,
  };
}

/** Level und, falls seit der letzten Medaille eines dazukam, `levelUp` mit dem Stand davor. */
function level(a: Account) {
  const progress = levelProgress(a.xp);
  return { level: progress, levelUp: progress.level > a.levelSeen ? { from: a.levelSeen, to: progress.level } : null };
}

/**
 * Prüfschemas der häufig aufgerufenen Routen. Sie werden einmal beim Laden gebaut: Ein Schema bei jeder
 * Anfrage neu zusammenzusetzen, kostet unter Last spürbar Rechenzeit.
 */
const idSchema = z.string().uuid();
const categorySchema = z.object({ categoryId: z.string().max(60) });
/** Eine angezeigte Position, bei Reihenfolge-Fragen alle vier in der gewählten Folge. */
const position = z.number().int().min(0).max(3);
const answerSchema = z.object({
  choice: z.union([position, z.array(position).length(4)]).nullable(),
  /** Gewählter Wert einer Schätzfrage. */
  estimate: z.number().finite().optional(),
  /** Vom Client gemessene Antwortzeit einer Zoomfrage in ms; die Spielregeln prüfen sie. */
  clientMs: z.number().finite().optional(),
});
const leaderboardKindSchema = z.enum(['weekly', 'elo', 'authors']);

/** Öffentliche Sicht auf das eigene Konto. „Heute“ ist der Kalendertag in der Zeitzone der Instanz. */
export function publicAccount(a: Account, now: Date, timeZone: string) {
  const today = dayKey(now, timeZone);
  return {
    id: a.id,
    nickname: a.nickname,
    avatar: a.avatar,
    email: a.email,
    isGuest: a.isGuest,
    isAdmin: a.isAdmin,
    elo: a.elo,
    xp: a.xp,
    gamesPlayed: a.gamesPlayed,
    ...streak(a, today),
    playedToday: a.lastPlayedOn === today,
    ...level(a),
  };
}

export function createApp(ctx: ApiContext) {
  const app = new Hono<Env>();
  const { services } = ctx;
  const now = services.now;
  const view = (a: Account) => publicAccount(a, now(), services.timeZone);

  // Zeit von der Annahme bis zur fertigen Antwort. Nur damit lässt sich ein Hänger im Spiel hinterher einordnen:
  // Zusammen mit den Meldungen der Datenbankschicht zeigt er, ob die Anfrage auf eine Verbindung, eine Sperre
  // oder den Prozess selbst gewartet hat.
  if (ctx.onSlowRequest) {
    const slowMs = ctx.slowRequestMs ?? 2000;
    app.use('/api/*', async (c, next) => {
      const started = performance.now();
      await next();
      const ms = performance.now() - started;
      if (ms >= slowMs) {
        ctx.onSlowRequest!({ method: c.req.method, route: routePath(c, -1) || '(unbekannt)', status: c.res.status, ms: Math.round(ms) });
      }
    });
  }

  app.use(
    '/api/*',
    cors({
      origin: (origin) => (ctx.corsOrigins.includes(origin) ? origin : null),
      credentials: true,
      allowHeaders: ['Content-Type', 'Authorization', 'Accept-Language'],
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 600,
    }),
  );

  // CSRF-Schutz: CORS verbirgt nur die Antwort, ein fremdes Formular-POST würde trotzdem ausgeführt.
  // Browser schicken bei POST, PUT, PATCH und DELETE immer einen Origin-Header mit; Anfragen ohne Origin
  // (curl, Skripte) kommen nicht aus einem Browser und tragen kein Cookie eines Opfers.
  app.use('/api/*', async (c, next) => {
    const origin = c.req.header('origin');
    if (!SAFE_METHODS.has(c.req.method) && origin !== undefined && !ctx.corsOrigins.includes(origin)) {
      throw new DomainError('forbidden', 'Anfrage von einer fremden Seite abgelehnt');
    }
    await next();
  });

  const clientIp = (c: Context): string => {
    if (ctx.trustProxy) {
      // Der letzte Eintrag stammt vom eigenen Proxy; davor steht, was der Client selbst mitgeschickt hat.
      const forwarded = c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim();
      if (forwarded) return forwarded;
    }
    const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming;
    return incoming?.socket?.remoteAddress ?? 'unknown';
  };

  // Vor Sitzung und Routen: Sonst liegt jeder Körper ganz im Speicher, bevor zod seine Längen prüft, auch ohne Anmeldung.
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: () => {
        throw new DomainError('payload_too_large', 'Die Anfrage ist zu groß');
      },
    }),
  );

  // Sitzung aus Bearer-Token (App) oder Cookie (Web) lesen.
  const loadSession: MiddlewareHandler<Env> = async (c, next) => {
    const header = c.req.header('authorization');
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : (getCookie(c, SESSION_COOKIE) ?? null);
    c.set('token', token);
    // Das Postfach fragt die F-Droid-App im Hintergrund ab (die Weboberfläche nie): keine Aktivität des Spielers.
    const background = c.req.path === '/api/notifications';
    // Was die Oberfläche darstellen kann; alte Apps melden nichts und können nur Text.
    const questionTypes = parseQuestionTypes(c.req.query(QUESTION_TYPES_PARAM));
    c.set('questionTypes', questionTypes);
    c.set('account', token ? await getSessionAccount(services.db, token, now(), { background, questionTypes }) : null);
    await next();
  };
  app.use('/api/*', loadSession);

  const requireAccount = (c: Context<Env>): Account => {
    const account = c.get('account');
    if (!account) throw new AuthError('unauthenticated', 'Bitte melde dich an');
    return account;
  };

  // Lax: Nur die Weboberfläche nutzt das Cookie, und sie läuft auf demselben Ursprung wie die API.
  // Die App schickt ein Bearer-Token. Mit 'None' ginge das Cookie auch bei Formular-POSTs fremder Seiten mit.
  const startSession = (c: Context, token: string, ttlDays: number) =>
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      secure: ctx.cookieSecure,
      sameSite: 'Lax',
      path: '/',
      maxAge: ttlDays * 86_400,
    });

  const json = async <T extends z.ZodTypeAny>(c: Context, schema: T): Promise<z.infer<T>> => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      body = {};
    }
    return schema.parse(body);
  };

  /** Sprache des Clients (Accept-Language): bestimmt Meldungen sowie Sprache neuer Partien und Fragen. */
  const lang = (c: Context) => pickLanguage(c.req.header('accept-language'));
  const msg = (c: Context, message: Message) => renderMessage(message, lang(c));

  app.onError((err, c) => {
    if (err instanceof ZodError) {
      return c.json({ error: { code: 'invalid_request', message: msg(c, 'Ungültige Eingabe'), details: err.flatten() } }, 400);
    }
    if (err instanceof DomainError) {
      return c.json({ error: { code: err.code, message: err.messageIn(lang(c)) } }, err.httpStatus as 400);
    }
    console.error(err);
    return c.json({ error: { code: 'internal', message: msg(c, 'Interner Fehler') } }, 500);
  });

  app.notFound((c) => c.json({ error: { code: 'not_found', message: msg(c, 'Nicht gefunden') } }, 404));

  const loginResponse = (c: Context, r: Awaited<ReturnType<typeof redeemLink>>) => {
    startSession(c, r.sessionToken, services.auth.config.sessionTtlDays);
    return c.json({
      account: view(r.account),
      sessionToken: r.sessionToken,
      created: r.created,
      mergedGuest: r.mergedGuest,
    });
  };

  const subscribeSchema = z.object({
    channel: z.enum(['webpush', 'unifiedpush', 'fcm']),
    endpoint: z.string().max(4096),
    keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }).nullish(),
    // Welche Arten von Benachrichtigungen die App kennt; ohne Angabe Version 1.
    version: z.number().int().min(1).max(1000).optional(),
  });

  const gameId = (c: Context) => idSchema.parse(c.req.param('id'));

  const reasons = z.enum(REPORT_REASONS);

  const questionInput = z.object({
    text: z.string().max(400),
    // Vier, bei Schätzfragen keine; welches von beiden gilt, prüft der Service.
    answers: z.array(z.string().max(200)).max(4),
    correctIndex: z.number().int().min(0).max(3),
    source: z.string().max(300).nullish().transform((v) => v ?? null),
    imageAlt: z.string().max(400).nullish(),
    estimate: z
      .object({
        target: z.number().finite(),
        min: z.number().finite(),
        max: z.number().finite(),
        step: z.number().finite(),
        unit: z.string().max(100).nullish().transform((v) => v ?? null),
      })
      .nullish(),
    values: z.array(z.string().max(60)).length(4).nullish(),
  });

  const uuid = (c: Context, name: string) => idSchema.parse(c.req.param(name));

  const routes = app
    .get('/api/health', (c) => c.json({ ok: true }))

    // Android prüft hier, ob die App Links dieser Domain öffnen darf (Anmeldelink aus der E-Mail).
    .get('/.well-known/assetlinks.json', (c) => c.json(assetLinks(ctx.androidCertSha256 ?? [])))

    // Öffentlich: steht ohnehin im Impressum. Kommt aus der .env, damit die Angaben nicht im Repository liegen.
    .get('/api/operator', (c) => c.json({ operator: ctx.operator ?? null }))

    // --- Konto und Anmeldung -------------------------------------------------

    .post('/api/guest', async (c) => {
      const existing = c.get('account');
      if (existing) return c.json({ account: view(existing), sessionToken: c.get('token') });
      const { account, sessionToken } = await createGuest(services.auth, {
        ip: clientIp(c),
        userAgent: c.req.header('user-agent'),
        language: lang(c),
      });
      startSession(c, sessionToken, services.auth.config.guestSessionTtlDays);
      return c.json({ account: view(account), sessionToken }, 201);
    })

    .post('/api/auth/request', async (c) => {
      const { email } = await json(c, z.object({ email: z.string().max(254) }));
      const current = c.get('account');
      await requestLogin(services.auth, {
        email,
        ip: clientIp(c),
        guestAccountId: current?.isGuest ? current.id : undefined,
        language: lang(c),
      });
      return c.json({ ok: true });
    })


    .post('/api/auth/verify-link', async (c) => {
      const { token } = await json(c, z.object({ token: z.string().min(10).max(200) }));
      return loginResponse(
        c,
        await redeemLink(services.auth, {
          token,
          currentAccountId: c.get('account')?.id,
          userAgent: c.req.header('user-agent'),
          language: lang(c),
        }),
      );
    })

    .post('/api/auth/verify-code', async (c) => {
      const { email, code } = await json(c, z.object({ email: z.string().max(254), code: z.string().max(20) }));
      return loginResponse(
        c,
        await redeemCode(services.auth, {
          email,
          code,
          currentAccountId: c.get('account')?.id,
          userAgent: c.req.header('user-agent'),
          language: lang(c),
        }),
      );
    })

    .post('/api/auth/logout', async (c) => {
      const token = c.get('token');
      if (token) {
        await removeSessionSubscriptions(services.db, token);
        await deleteSession(services.db, token);
      }
      deleteCookie(c, SESSION_COOKIE, { path: '/' });
      return c.json({ ok: true });
    })

    .get('/api/me', async (c) => {
      const account = requireAccount(c);
      const { role, progress } = await getRoleInfo(services.questions, account.id);
      return c.json({ account: view(account), role, permissions: permissionsOf(role), progress });
    })

    .get('/api/me/stats', async (c) =>
      c.json(await getPlayerStats(services.db, requireAccount(c).id, dayKey(now(), services.timeZone))),
    )

    .patch('/api/me', async (c) => {
      const account = requireAccount(c);
      const body = await json(
        c,
        z.object({
          nickname: z.string().max(60).optional(),
          avatar: z.string().max(40).nullable().optional(),
          streakWarning: z.boolean().optional(),
        }),
      );
      let updated = account;
      if (body.nickname !== undefined) updated = await changeNickname(services.db, account.id, body.nickname, { allowReserved: account.isAdmin });
      if (body.avatar !== undefined) updated = await changeAvatar(services.db, account.id, body.avatar);
      if (body.streakWarning !== undefined) {
        await setStreakWarning(services.db, account.id, body.streakWarning);
        updated = { ...updated, streakWarning: body.streakWarning };
      }
      return c.json({ account: view(updated) });
    })

    .post('/api/me/level-seen', async (c) => {
      const account = requireAccount(c);
      const body = await json(c, z.object({ level: z.number().int().min(1).max(10_000) }));
      return c.json({ account: view(await markLevelSeen(services.db, account.id, body.level)) });
    })

    // Konto endgültig löschen (Gast oder registriert); die Sitzung endet damit ebenfalls.
    .delete('/api/me', async (c) => {
      await deleteAccount(services, requireAccount(c).id);
      deleteCookie(c, SESSION_COOKIE, { path: '/' });
      return c.json({ ok: true });
    })

    // --- Benachrichtigungen -----------------------------------------------------

    .get('/api/push/config', (c) =>
      c.json({ webpush: ctx.push?.vapidPublicKey ? { publicKey: ctx.push.vapidPublicKey } : null, fcm: ctx.push?.fcmEnabled ?? false }),
    )


    .post('/api/push/subscriptions', async (c) => {
      const account = requireAccount(c);
      const input = await json(c, subscribeSchema);
      await addSubscription(services.db, account.id, input, now(), { allowPrivate: ctx.push?.allowPrivateEndpoints }, c.get('token'));
      return c.json({ ok: true }, 201);
    })

    .delete('/api/push/subscriptions', async (c) => {
      const account = requireAccount(c);
      const input = await json(c, subscribeSchema.pick({ channel: true, endpoint: true }));
      await removeSubscription(services.db, account.id, input.channel, input.endpoint);
      return c.json({ ok: true });
    })

    // Postfach zum Abfragen (F-Droid-App ohne Google-Dienste): nur Neues seit der letzten ID.
    // Mit `wait=<Sekunden>` (höchstens 30) hält der Server die Anfrage offen, bis etwas Neues da ist.
    // `v=<Version>` sagt, welche Arten die App kennt; ältere Apps schicken nichts und bekommen die neueren nicht.
    .get('/api/notifications', async (c) => {
      const account = requireAccount(c);
      const after = Math.max(0, Number(c.req.query('after') ?? 0) || 0);
      const wait = Math.min(Math.max(Number(c.req.query('wait') ?? 0) || 0, 0), 30);
      const version = Math.min(Math.max(Math.trunc(Number(c.req.query('v') ?? 1)) || 1, 1), 1000);
      if (wait === 0) return c.json(await listNotifications(services.db, account.id, after, { version }));
      return c.json(await waitForNotifications(services.db, account.id, after, { waitMs: wait * 1000, signal: c.req.raw.signal, version }));
    })

    // --- Blockieren -------------------------------------------------------------

    .post('/api/blocks/:accountId', async (c) => {
      await blockAccount(services.games, requireAccount(c).id, uuid(c, 'accountId'));
      return c.json({ ok: true });
    })

    .delete('/api/blocks/:accountId', async (c) => {
      await unblockAccount(services.games, requireAccount(c).id, uuid(c, 'accountId'));
      return c.json({ ok: true });
    })

    // --- Freunde ----------------------------------------------------------------

    .get('/api/friends', async (c) => c.json({ friends: await listFriends(services.games, requireAccount(c).id) }))

    // Nur Gegner aus einer gemeinsamen Partie; die Oberfläche bietet es am Ende einer Partie an.
    .post('/api/friends/:accountId', async (c) => {
      await addFriend(services.games, requireAccount(c).id, uuid(c, 'accountId'));
      return c.json({ ok: true });
    })

    .delete('/api/friends/:accountId', async (c) => {
      await removeFriend(services.games, requireAccount(c).id, uuid(c, 'accountId'));
      return c.json({ ok: true });
    })

    // Startet sofort eine Freundespartie gegen den Freund (oder führt in die laufende).
    .post('/api/friends/:accountId/game', async (c) =>
      c.json(await challengeFriend(services.games, requireAccount(c).id, uuid(c, 'accountId'), lang(c)), 201),
    )

    // --- Einladungen -------------------------------------------------------------

    // Persönlicher Einladungslink (dauerhaft, beliebig oft nutzbar); legt ihn beim ersten Mal an.
    // Die Sprache der Fragen folgt dem Besitzer, deshalb POST mit seiner aktuellen Sprache.
    .post('/api/invite-link', async (c) => c.json(await getInviteLink(services.games, requireAccount(c).id, lang(c))))

    .get('/api/invites/:code', async (c) => {
      const info = await getInvite(services.games, c.req.param('code'));
      // Ohne Konto-ID: der Avatar kommt fertig aufgelöst, auch wenn der Einladende keinen gewählt hat.
      const avatar = formatAvatar(avatarOf(info.creator.id, info.creator.avatar));
      const flame = info.creator.flame;
      return c.json({ creator: { nickname: info.creator.nickname, avatar, flame }, expired: info.expired, language: info.language });
    })

    .post('/api/invites/:code/join', async (c) => {
      const account = requireAccount(c);
      return c.json(await joinFriendGame(services.games, c.req.param('code'), account.id));
    })

    // --- Clubs (docs/clubs.md) -----------------------------------------------

    .get('/api/clubs', async (c) => c.json({ clubs: await listClubs(services.games, requireAccount(c).id) }))

    .post('/api/clubs', async (c) => {
      const account = requireAccount(c);
      const input = await json(c, z.object({ name: z.string().max(100), language: z.string().max(10) }));
      return c.json(await createClub(services.games, account.id, input), 201);
    })

    .get('/api/clubs/:id', async (c) => c.json(await getClub(services.games, uuid(c, 'id'), requireAccount(c).id)))

    .patch('/api/clubs/:id', async (c) => {
      const account = requireAccount(c);
      const { name } = await json(c, z.object({ name: z.string().max(100) }));
      await renameClub(services.games, uuid(c, 'id'), account.id, name);
      return c.json({ ok: true });
    })

    .delete('/api/clubs/:id', async (c) => {
      await dissolveClub(services.games, uuid(c, 'id'), requireAccount(c).id);
      return c.json({ ok: true });
    })

    // Neuer Clublink; der alte führt nicht mehr hinein.
    .post('/api/clubs/:id/link', async (c) => {
      await renewClubLink(services.games, uuid(c, 'id'), requireAccount(c).id);
      return c.json({ ok: true });
    })

    // Austreten (eigene ID) oder, als Gründer, jemanden entfernen.
    .delete('/api/clubs/:id/members/:accountId', async (c) => {
      await removeClubMember(services.games, uuid(c, 'id'), requireAccount(c).id, uuid(c, 'accountId'));
      return c.json({ ok: true });
    })

    // Fordert das Mitglied heraus (oder führt in die laufende Freundespartie).
    .post('/api/clubs/:id/members/:accountId/game', async (c) =>
      c.json(await challengeClubMember(services.games, uuid(c, 'id'), requireAccount(c).id, uuid(c, 'accountId')), 201),
    )

    // Vorschau des Clublinks, auch ohne Konto; `clubId` steht nur für Mitglieder da.
    .get('/api/club-invites/:code', async (c) =>
      c.json(await getClubInvite(services.games, c.req.param('code'), c.get('account')?.id ?? null)),
    )

    .post('/api/club-invites/:code/join', async (c) => {
      const account = requireAccount(c);
      return c.json(await joinClub(services.games, c.req.param('code'), account.id));
    })

    // Die eigenen Clubs, je mit dem, was man dort mit diesem Freund tun kann (Menü in der Freundesliste).
    .get('/api/friends/:accountId/clubs', async (c) =>
      c.json({ clubs: await listInvitableClubs(services.games, requireAccount(c).id, uuid(c, 'accountId')) }),
    )

    .post('/api/clubs/:id/invitations', async (c) => {
      const account = requireAccount(c);
      const { accountId } = await json(c, z.object({ accountId: idSchema }));
      await inviteToClub(services.games, uuid(c, 'id'), account.id, accountId);
      return c.json({ ok: true });
    })

    .get('/api/club-invitations', async (c) => c.json({ invitations: await listClubInvitations(services.games, requireAccount(c).id) }))

    .post('/api/club-invitations/:id/accept', async (c) =>
      c.json(await acceptClubInvitation(services.games, uuid(c, 'id'), requireAccount(c).id)),
    )

    .post('/api/club-invitations/:id/decline', async (c) => {
      await declineClubInvitation(services.games, uuid(c, 'id'), requireAccount(c).id);
      return c.json({ ok: true });
    })

    // --- Partien -------------------------------------------------------------

    .get('/api/games', async (c) => c.json({ games: await listGames(services.games, requireAccount(c).id) }))

    .post('/api/games', async (c) => c.json(await createFriendGame(services.games, requireAccount(c).id, lang(c)), 201))


    .get('/api/games/:id', async (c) => c.json(await getGame(services.games, gameId(c), requireAccount(c).id)))

    .delete('/api/games/:id', async (c) => {
      await cancelWaitingGame(services.games, gameId(c), requireAccount(c).id);
      return c.json({ ok: true });
    })

    .post('/api/games/:id/category', async (c) => {
      const { categoryId } = await json(c, categorySchema);
      return c.json(await chooseCategory(services.games, gameId(c), requireAccount(c).id, categoryId, c.get('questionTypes')));
    })

    .get('/api/games/:id/question', async (c) =>
      c.json(await startQuestion(services.games, gameId(c), requireAccount(c).id, c.get('questionTypes'))),
    )

    .get('/api/games/:id/rounds/:round/review', async (c) => {
      const round = Number(c.req.param('round'));
      if (!Number.isInteger(round) || round < 0 || round > 20) throw new GameError('not_found', 'Runde nicht gefunden');
      return c.json({ questions: await getRoundReview(services.games, gameId(c), requireAccount(c).id, round) });
    })

    .post('/api/games/:id/answer', async (c) => {
      const { choice, ...extra } = await json(c, answerSchema);
      return c.json(await submitAnswer(services.games, gameId(c), requireAccount(c).id, choice, extra));
    })

    .post('/api/games/:id/forfeit', async (c) =>
      c.json(await forfeitGame(services.games, gameId(c), requireAccount(c).id)),
    )

    // Das Ergebnis wurde angezeigt: die Partie steht danach nicht mehr unter „Neue Ergebnisse“.
    .post('/api/games/:id/seen', async (c) => {
      await markResultSeen(services.games, gameId(c), requireAccount(c).id);
      return c.json({ ok: true });
    })

    // Revanche: startet sofort eine neue Freundespartie gegen denselben Gegner.
    .post('/api/games/:id/rematch', async (c) => c.json(await startRematch(services.games, gameId(c), requireAccount(c).id), 201))
    // Der Eingeladene lehnt die Revanche ab: die Partie ist abgebrochen und geht in keine Statistik ein.
    .post('/api/games/:id/rematch/decline', async (c) => c.json(await declineRematch(services.games, gameId(c), requireAccount(c).id)))

    // --- Zufallsgegner ---------------------------------------------------------

    .post('/api/matchmaking', async (c) => c.json(await findRandomOpponent(services.games, requireAccount(c).id, lang(c))))
    .get('/api/matchmaking', async (c) => c.json(await pollMatch(services.games, requireAccount(c).id)))
    .delete('/api/matchmaking', async (c) => {
      await leaveQueue(services.games, requireAccount(c).id);
      return c.json({ ok: true });
    })


    // --- Ranglisten ---------------------------------------------------------------

    .get('/api/leaderboards/:kind', async (c) => {
      const kind = leaderboardKindSchema.parse(c.req.param('kind'));
      const board = await services.leaderboards.get(kind, {
        viewerId: c.get('account')?.id ?? null,
        securedOnly: c.req.query('securedOnly') === '1',
      });
      return c.json(board);
    })

    // --- Kategorien, Meldungen, Beiträge -----------------------------------------

    .get('/api/categories', async (c) => c.json({ categories: await listCategories(services.questions) }))


    .post('/api/questions/:id/report', async (c) => {
      const { reason, comment } = await json(c, z.object({ reason: reasons, comment: z.string().max(MAX_REPORT_COMMENT).optional() }));
      return c.json(await reportQuestion(services.questions, requireAccount(c).id, uuid(c, 'id'), reason, comment));
    })

    .get('/api/contributions', async (c) =>
      c.json({ contributions: await listMyContributions(services.questions, requireAccount(c).id, lang(c)) }),
    )

    .post('/api/contributions', async (c) => {
      const body = await json(c, questionInput.extend({ categoryId: z.string().max(60) }));
      const { categoryId, ...input } = body;
      return c.json(await submitQuestion(services.questions, requireAccount(c).id, categoryId, input, lang(c)), 201);
    })

    .post('/api/questions/:id/corrections', async (c) => {
      const input = await json(c, questionInput);
      return c.json(await submitCorrection(services.questions, requireAccount(c).id, uuid(c, 'id'), input), 201);
    })

    // --- Review ---------------------------------------------------------------------

    .get('/api/review/count', async (c) => c.json(await countReviewTasks(services.questions, requireAccount(c).id)))

    .get('/api/review/queue', async (c) => c.json(await getReviewQueue(services.questions, requireAccount(c).id)))

    .post('/api/review/contributions/:id', async (c) => {
      const { decision, note } = await json(c, z.object({ decision: z.enum(['accept', 'reject']), note: z.string().max(500).optional() }));
      await decideContribution(services.questions, requireAccount(c).id, uuid(c, 'id'), decision, note);
      return c.json({ ok: true });
    })

    .post('/api/review/questions/:id/release', async (c) => {
      await releaseLockedQuestion(services.questions, requireAccount(c).id, uuid(c, 'id'));
      return c.json({ ok: true });
    })

    // --- Administration -------------------------------------------------------------

    .get('/api/admin/questions', async (c) => {
      const q = c.req.query();
      const status = q.status ? z.enum(QUESTION_STATUSES).parse(q.status) : undefined;
      const sort = q.sort ? z.enum(ADMIN_QUESTION_SORTS).parse(q.sort) : undefined;
      const only = q.only ? z.enum(ADMIN_QUESTION_ONLY).parse(q.only) : undefined;
      return c.json(
        await adminListQuestions(services.questions, requireAccount(c).id, {
          status,
          sort,
          only,
          language: q.language || undefined,
          categoryId: q.categoryId || undefined,
          search: q.search || undefined,
          limit: q.limit ? Number(q.limit) : undefined,
          offset: q.offset ? Number(q.offset) : undefined,
        }),
      );
    })

    .put('/api/admin/questions/:id', async (c) => {
      const input = await json(c, questionInput.extend({ categoryId: z.string().max(60).optional() }));
      await adminEditQuestion(services.questions, requireAccount(c).id, uuid(c, 'id'), input);
      return c.json({ ok: true });
    })

    .post('/api/admin/questions/:id/status', async (c) => {
      const { status } = await json(c, z.object({ status: z.enum(QUESTION_STATUSES) }));
      await adminSetQuestionStatus(services.questions, requireAccount(c).id, uuid(c, 'id'), status);
      return c.json({ ok: true });
    })

    .post('/api/admin/contributions/:id', async (c) => {
      const { decision } = await json(c, z.object({ decision: z.enum(['apply', 'withdraw']) }));
      await adminResolveOwnCorrection(services.questions, requireAccount(c).id, uuid(c, 'id'), decision);
      return c.json({ ok: true });
    })

    .get('/api/admin/accounts', async (c) => {
      const games = z.coerce.number().int().min(0).max(1_000_000).optional();
      const q = z
        .object({
          search: z.string().max(200).optional(),
          status: z.enum(['guest', 'registered']).optional(),
          role: z.enum(['player', 'author', 'reviewer', 'admin']).optional(),
          minGames: games,
          maxGames: games,
          limit: z.coerce.number().int().optional(),
          offset: z.coerce.number().int().optional(),
        })
        .parse(c.req.query());
      return c.json(await adminListAccounts(services.questions, requireAccount(c).id, q));
    })

    .delete('/api/admin/accounts/:id', async (c) => {
      await adminDeleteAccount(services, requireAccount(c).id, uuid(c, 'id'));
      return c.json({ ok: true });
    })

    .post('/api/admin/accounts/:id/admin', async (c) => {
      const { isAdmin } = await json(c, z.object({ isAdmin: z.boolean() }));
      await setAdminFlag(services.questions, requireAccount(c).id, uuid(c, 'id'), isAdmin);
      return c.json({ ok: true });
    })

    .post('/api/admin/accounts/:id/reviewer', async (c) => {
      const { isReviewer } = await json(c, z.object({ isReviewer: z.boolean() }));
      await setReviewerFlag(services.questions, requireAccount(c).id, uuid(c, 'id'), isReviewer);
      return c.json({ ok: true });
    })

    // --- Auswertung -----------------------------------------------------------------

    .get('/api/admin/stats/overview', async (c) => {
      const q = z
        .object({ days: z.coerce.number().int().min(1).max(3650).optional(), language: z.string().max(10).optional() })
        .parse(c.req.query());
      return c.json(await adminStatsOverview(services.stats, requireAccount(c).id, { days: q.days, language: q.language || undefined }));
    })

    .get('/api/admin/stats/questions', async (c) => {
      const q = z
        .object({
          language: z.string().max(10).optional(),
          categoryId: z.string().max(60).optional(),
          flag: z.enum(['suspicious', 'negative_discrimination']).optional(),
          sort: z.enum(['rate_asc', 'rate_desc', 'answers', 'discrimination', 'timeouts']).optional(),
          includeFew: z.enum(['0', '1']).optional(),
          limit: z.coerce.number().int().optional(),
          offset: z.coerce.number().int().optional(),
        })
        .parse(c.req.query());
      return c.json(
        await adminQuestionStats(services.stats, requireAccount(c).id, {
          ...q,
          language: q.language || undefined,
          categoryId: q.categoryId || undefined,
          includeFew: q.includeFew === '1',
        }),
      );
    });

  return routes;
}

/** Typ der API mit allen Routen und Antworten. Die Weboberfläche leitet ihre Antworttypen daraus ab. */
export type AppType = ReturnType<typeof createApp>;
