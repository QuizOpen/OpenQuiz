import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z, ZodError } from 'zod';
import { pickLanguage, translateMessage } from './i18n';
import { activeStreak, dayKey, levelProgress } from '@openquiz/core';
import {
  AuthError,
  GameError,
  cancelWaitingGame,
  changeNickname,
  chooseCategory,
  createFriendGame,
  createGuest,
  deleteSession,
  findRandomOpponent,
  forfeitGame,
  getCurrentQuestion,
  getGame,
  getInvite,
  getSessionAccount,
  joinFriendGame,
  leaveQueue,
  listGames,
  pollMatch,
  redeemCode,
  redeemLink,
  requestLogin,
  submitAnswer,
  type Account,
  type AuthDeps,
  type GameDeps,
  type QuestionDeps,
  QuestionError,
  PushError,
  addSubscription,
  removeSubscription,
  listNotifications,
  getLeaderboard,
  adminEditQuestion,
  adminListQuestions,
  adminSearchAccounts,
  adminSetQuestionStatus,
  decideContribution,
  getReviewQueue,
  getRoleInfo,
  getRoundReview,
  listMyContributions,
  proposeCorrection,
  releaseLockedQuestion,
  reportQuestion,
  setAdminFlag,
  submitQuestion,
} from '@openquiz/server';

export interface ApiContext {
  auth: AuthDeps;
  games: GameDeps;
  questions: QuestionDeps;
  /** Erlaubte Ursprünge für CORS (Web-Client und App). */
  corsOrigins: string[];
  /** Hinter einem Reverse-Proxy: Client-IP aus X-Forwarded-For lesen. */
  trustProxy: boolean;
  cookieSecure: boolean;
  /** Push-Einstellungen des Betreibers; ohne Angabe sind nur Postfach-Abfragen (Polling) möglich. */
  push?: { vapidPublicKey?: string | null; fcmEnabled?: boolean; allowPrivateEndpoints?: boolean };
}

export const SESSION_COOKIE = 'oq_session';

type Env = { Variables: { account: Account | null; token: string | null } };

const STATUS: Record<string, number> = {
  invalid_email: 400,
  invalid_nickname: 400,
  nickname_taken: 409,
  rate_limited: 429,
  invalid_token: 400,
  invalid_code: 400,
  expired: 410,
  unauthenticated: 401,
  not_found: 404,
  forbidden: 403,
  invalid_state: 409,
  limit_reached: 429,
  blocked: 403,
  not_enough_questions: 409,
  self_join: 400,
  rule_violation: 400,
  invalid_input: 400,
  not_seen: 403,
};

/** Öffentliche Sicht auf das eigene Konto. */
export function publicAccount(a: Account, now: Date = new Date()) {
  const today = dayKey(now);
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
    streakDays: activeStreak({ streakDays: a.streakDays, lastPlayedOn: a.lastPlayedOn }, today),
    playedToday: a.lastPlayedOn === today,
    level: levelProgress(a.xp),
  };
}

export function createApp(ctx: ApiContext) {
  const app = new Hono<Env>();
  const now = () => (ctx.auth.now ?? (() => new Date()))();

  app.use(
    '/api/*',
    cors({
      origin: (origin) => (ctx.corsOrigins.includes(origin) ? origin : null),
      credentials: true,
      allowHeaders: ['Content-Type', 'Authorization', 'Accept-Language'],
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 600,
    }),
  );

  const clientIp = (c: Context): string => {
    if (ctx.trustProxy) {
      const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
      if (forwarded) return forwarded;
    }
    const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming;
    return incoming?.socket?.remoteAddress ?? 'unknown';
  };

  // Sitzung aus Bearer-Token (App) oder Cookie (Web) lesen.
  const loadSession: MiddlewareHandler<Env> = async (c, next) => {
    const header = c.req.header('authorization');
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : (getCookie(c, SESSION_COOKIE) ?? null);
    c.set('token', token);
    c.set('account', token ? await getSessionAccount(ctx.auth.db, token, now()) : null);
    await next();
  };
  app.use('/api/*', loadSession);

  const requireAccount = (c: Context<Env>): Account => {
    const account = c.get('account');
    if (!account) throw new AuthError('unauthenticated', 'Bitte melde dich an');
    return account;
  };

  const startSession = (c: Context, token: string, ttlDays: number) =>
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      secure: ctx.cookieSecure,
      sameSite: ctx.cookieSecure ? 'None' : 'Lax',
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
  const msg = (c: Context, message: string) => translateMessage(message, lang(c));

  app.onError((err, c) => {
    if (err instanceof ZodError) {
      return c.json({ error: { code: 'invalid_request', message: msg(c, 'Ungültige Eingabe'), details: err.flatten() } }, 400);
    }
    if (err instanceof AuthError || err instanceof GameError || err instanceof QuestionError || err instanceof PushError) {
      return c.json({ error: { code: err.code, message: msg(c, err.message) } }, (STATUS[err.code] ?? 400) as 400);
    }
    console.error(err);
    return c.json({ error: { code: 'internal', message: msg(c, 'Interner Fehler') } }, 500);
  });

  app.notFound((c) => c.json({ error: { code: 'not_found', message: msg(c, 'Nicht gefunden') } }, 404));

  const loginResponse = (c: Context, r: Awaited<ReturnType<typeof redeemLink>>) => {
    startSession(c, r.sessionToken, ctx.auth.config.sessionTtlDays);
    return c.json({
      account: publicAccount(r.account, now()),
      sessionToken: r.sessionToken,
      created: r.created,
      mergedGuest: r.mergedGuest,
    });
  };

  const subscribeSchema = z.object({
    channel: z.enum(['webpush', 'unifiedpush', 'fcm']),
    endpoint: z.string().max(4096),
    keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }).nullish(),
  });

  const gameId = (c: Context) => z.string().uuid().parse(c.req.param('id'));

  const reasons = z.enum(['wrong_answer', 'outdated', 'unclear', 'offensive']);

  const questionInput = z.object({
    text: z.string().max(400),
    answers: z.array(z.string().max(200)).length(4),
    correctIndex: z.number().int().min(0).max(3),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
    source: z.string().max(300).nullish().transform((v) => v ?? null),
  });

  const uuid = (c: Context, name: string) => z.string().uuid().parse(c.req.param(name));

  const routes = app
    .get('/api/health', (c) => c.json({ ok: true }))

    // --- Konto und Anmeldung -------------------------------------------------

    .post('/api/guest', async (c) => {
      const existing = c.get('account');
      if (existing) return c.json({ account: publicAccount(existing, now()), sessionToken: c.get('token') });
      const { account, sessionToken } = await createGuest(ctx.auth, {
        ip: clientIp(c),
        userAgent: c.req.header('user-agent'),
      });
      startSession(c, sessionToken, ctx.auth.config.guestSessionTtlDays);
      return c.json({ account: publicAccount(account, now()), sessionToken }, 201);
    })

    .post('/api/auth/request', async (c) => {
      const { email } = await json(c, z.object({ email: z.string().max(254) }));
      const current = c.get('account');
      await requestLogin(ctx.auth, {
        email,
        ip: clientIp(c),
        guestAccountId: current?.isGuest ? current.id : undefined,
        language: lang(c),
      });
      return c.json({ ok: true });
    })


    .post('/api/auth/verify-link', async (c) => {
      const { token } = await json(c, z.object({ token: z.string().min(10).max(200) }));
      return loginResponse(c, await redeemLink(ctx.auth, { token, userAgent: c.req.header('user-agent') }));
    })

    .post('/api/auth/verify-code', async (c) => {
      const { email, code } = await json(c, z.object({ email: z.string().max(254), code: z.string().max(20) }));
      return loginResponse(c, await redeemCode(ctx.auth, { email, code, userAgent: c.req.header('user-agent') }));
    })

    .post('/api/auth/logout', async (c) => {
      const token = c.get('token');
      if (token) await deleteSession(ctx.auth.db, token);
      deleteCookie(c, SESSION_COOKIE, { path: '/' });
      return c.json({ ok: true });
    })

    .get('/api/me', async (c) => {
      const account = requireAccount(c);
      const { role, progress } = await getRoleInfo(ctx.questions, account.id);
      return c.json({ account: publicAccount(account, now()), role, progress });
    })

    .patch('/api/me', async (c) => {
      const account = requireAccount(c);
      const { nickname } = await json(c, z.object({ nickname: z.string().max(60) }));
      const updated = await changeNickname(ctx.auth.db, account.id, nickname, { allowReserved: account.isAdmin });
      return c.json({ account: publicAccount(updated, now()) });
    })

    // --- Benachrichtigungen -----------------------------------------------------

    .get('/api/push/config', (c) =>
      c.json({ webpush: ctx.push?.vapidPublicKey ? { publicKey: ctx.push.vapidPublicKey } : null, fcm: ctx.push?.fcmEnabled ?? false }),
    )


    .post('/api/push/subscriptions', async (c) => {
      const account = requireAccount(c);
      const input = await json(c, subscribeSchema);
      await addSubscription(ctx.auth.db, account.id, input, now(), { allowPrivate: ctx.push?.allowPrivateEndpoints });
      return c.json({ ok: true }, 201);
    })

    .delete('/api/push/subscriptions', async (c) => {
      const account = requireAccount(c);
      const input = await json(c, subscribeSchema.pick({ channel: true, endpoint: true }));
      await removeSubscription(ctx.auth.db, account.id, input.channel, input.endpoint);
      return c.json({ ok: true });
    })

    // Postfach zum Abfragen (F-Droid-App ohne Google-Dienste): nur Neues seit der letzten ID.
    .get('/api/notifications', async (c) => {
      const account = requireAccount(c);
      const after = Math.max(0, Number(c.req.query('after') ?? 0) || 0);
      return c.json(await listNotifications(ctx.auth.db, account.id, after));
    })

    // --- Blockieren -------------------------------------------------------------

    .post('/api/blocks/:accountId', async (c) => {
      const account = requireAccount(c);
      const target = z.string().uuid().parse(c.req.param('accountId'));
      if (target === account.id) throw new GameError('rule_violation', 'Du kannst dich nicht selbst blockieren');
      await ctx.auth.db.query(
        'INSERT INTO blocks (blocker_id, blocked_id, created_at) SELECT $1, id, $3 FROM accounts WHERE id = $2 ON CONFLICT DO NOTHING',
        [account.id, target, now()],
      );
      return c.json({ ok: true });
    })

    .delete('/api/blocks/:accountId', async (c) => {
      const account = requireAccount(c);
      const target = z.string().uuid().parse(c.req.param('accountId'));
      await ctx.auth.db.query('DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2', [account.id, target]);
      return c.json({ ok: true });
    })

    // --- Einladungen -------------------------------------------------------------

    .get('/api/invites/:code', async (c) => {
      const info = await getInvite(ctx.games, c.req.param('code'));
      return c.json({ creator: { nickname: info.creator.nickname, avatar: info.creator.avatar }, expired: info.expired, language: info.language });
    })

    .post('/api/invites/:code/join', async (c) => {
      const account = requireAccount(c);
      return c.json(await joinFriendGame(ctx.games, c.req.param('code'), account.id));
    })

    // --- Partien -------------------------------------------------------------

    .get('/api/games', async (c) => c.json({ games: await listGames(ctx.games, requireAccount(c).id) }))

    .post('/api/games', async (c) => c.json(await createFriendGame(ctx.games, requireAccount(c).id, lang(c)), 201))


    .get('/api/games/:id', async (c) => c.json(await getGame(ctx.games, gameId(c), requireAccount(c).id)))

    .delete('/api/games/:id', async (c) => {
      await cancelWaitingGame(ctx.games, gameId(c), requireAccount(c).id);
      return c.json({ ok: true });
    })

    .post('/api/games/:id/category', async (c) => {
      const { categoryId } = await json(c, z.object({ categoryId: z.string().max(60) }));
      return c.json(await chooseCategory(ctx.games, gameId(c), requireAccount(c).id, categoryId));
    })

    .get('/api/games/:id/question', async (c) =>
      c.json(await getCurrentQuestion(ctx.games, gameId(c), requireAccount(c).id)),
    )

    .get('/api/games/:id/rounds/:round/review', async (c) => {
      const round = Number(c.req.param('round'));
      if (!Number.isInteger(round) || round < 0 || round > 20) throw new GameError('not_found', 'Runde nicht gefunden');
      return c.json({ questions: await getRoundReview(ctx.games, gameId(c), requireAccount(c).id, round) });
    })

    .post('/api/games/:id/answer', async (c) => {
      const { choice } = await json(c, z.object({ choice: z.number().int().min(0).max(3).nullable() }));
      return c.json(await submitAnswer(ctx.games, gameId(c), requireAccount(c).id, choice));
    })

    .post('/api/games/:id/forfeit', async (c) =>
      c.json(await forfeitGame(ctx.games, gameId(c), requireAccount(c).id)),
    )

    // --- Zufallsgegner ---------------------------------------------------------

    .post('/api/matchmaking', async (c) => c.json(await findRandomOpponent(ctx.games, requireAccount(c).id, lang(c))))
    .get('/api/matchmaking', async (c) => c.json(await pollMatch(ctx.games, requireAccount(c).id)))
    .delete('/api/matchmaking', async (c) => {
      await leaveQueue(ctx.games, requireAccount(c).id);
      return c.json({ ok: true });
    })


    // --- Ranglisten ---------------------------------------------------------------

    .get('/api/leaderboards/:kind', async (c) => {
      const kind = z.enum(['weekly', 'elo', 'authors']).parse(c.req.param('kind'));
      const board = await getLeaderboard(ctx.auth.db, kind, {
        viewerId: c.get('account')?.id ?? null,
        securedOnly: c.req.query('securedOnly') === '1',
        now: now(),
      });
      return c.json(board);
    })

    // --- Kategorien, Meldungen, Beiträge -----------------------------------------

    .get('/api/categories', async (c) => {
      const { rows } = await ctx.auth.db.query('SELECT id, name FROM categories ORDER BY position, name');
      return c.json({ categories: rows });
    })


    .post('/api/questions/:id/report', async (c) => {
      const { reason } = await json(c, z.object({ reason: reasons }));
      return c.json(await reportQuestion(ctx.questions, requireAccount(c).id, uuid(c, 'id'), reason));
    })

    .get('/api/contributions', async (c) =>
      c.json({ contributions: await listMyContributions(ctx.questions, requireAccount(c).id) }),
    )

    .post('/api/contributions', async (c) => {
      const body = await json(c, questionInput.extend({ categoryId: z.string().max(60) }));
      const { categoryId, ...input } = body;
      return c.json(await submitQuestion(ctx.questions, requireAccount(c).id, categoryId, input, lang(c)), 201);
    })

    .post('/api/questions/:id/corrections', async (c) => {
      const input = await json(c, questionInput);
      return c.json(await proposeCorrection(ctx.questions, requireAccount(c).id, uuid(c, 'id'), input), 201);
    })

    // --- Review ---------------------------------------------------------------------

    .get('/api/review/queue', async (c) => c.json(await getReviewQueue(ctx.questions, requireAccount(c).id)))

    .post('/api/review/contributions/:id', async (c) => {
      const { decision, note } = await json(c, z.object({ decision: z.enum(['accept', 'reject']), note: z.string().max(500).optional() }));
      await decideContribution(ctx.questions, requireAccount(c).id, uuid(c, 'id'), decision, note);
      return c.json({ ok: true });
    })

    .post('/api/review/questions/:id/release', async (c) => {
      await releaseLockedQuestion(ctx.questions, requireAccount(c).id, uuid(c, 'id'));
      return c.json({ ok: true });
    })

    // --- Administration -------------------------------------------------------------

    .get('/api/admin/questions', async (c) => {
      const q = c.req.query();
      const status = q.status ? z.enum(['unverified', 'pending', 'approved', 'locked', 'removed']).parse(q.status) : undefined;
      return c.json(
        await adminListQuestions(ctx.questions, requireAccount(c).id, {
          status,
          categoryId: q.categoryId || undefined,
          search: q.search || undefined,
          limit: q.limit ? Number(q.limit) : undefined,
          offset: q.offset ? Number(q.offset) : undefined,
        }),
      );
    })

    .put('/api/admin/questions/:id', async (c) => {
      const input = await json(c, questionInput.extend({ categoryId: z.string().max(60).optional() }));
      await adminEditQuestion(ctx.questions, requireAccount(c).id, uuid(c, 'id'), input);
      return c.json({ ok: true });
    })

    .post('/api/admin/questions/:id/status', async (c) => {
      const { status } = await json(c, z.object({ status: z.enum(['unverified', 'pending', 'approved', 'locked', 'removed']) }));
      await adminSetQuestionStatus(ctx.questions, requireAccount(c).id, uuid(c, 'id'), status);
      return c.json({ ok: true });
    })

    .get('/api/admin/accounts', async (c) =>
      c.json({ accounts: await adminSearchAccounts(ctx.questions, requireAccount(c).id, c.req.query('search') ?? '') }),
    )

    .post('/api/admin/accounts/:id/admin', async (c) => {
      const { isAdmin } = await json(c, z.object({ isAdmin: z.boolean() }));
      await setAdminFlag(ctx.questions, requireAccount(c).id, uuid(c, 'id'), isAdmin);
      return c.json({ ok: true });
    });

  return routes;
}

/** Typ der API mit allen Routen und Antworten. Die Weboberfläche leitet ihre Antworttypen daraus ab. */
export type AppType = ReturnType<typeof createApp>;
