import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z, ZodError } from 'zod';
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
} from '@openquiz/server';

export interface ApiContext {
  auth: AuthDeps;
  games: GameDeps;
  /** Erlaubte Ursprünge für CORS (Web-Client und App). */
  corsOrigins: string[];
  /** Hinter einem Reverse-Proxy: Client-IP aus X-Forwarded-For lesen. */
  trustProxy: boolean;
  cookieSecure: boolean;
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
};

/** Öffentliche Sicht auf das eigene Konto. */
export function publicAccount(a: Account) {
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
    streakDays: a.streakDays,
  };
}

export function createApp(ctx: ApiContext): Hono<Env> {
  const app = new Hono<Env>();
  const now = () => (ctx.auth.now ?? (() => new Date()))();

  app.use(
    '/api/*',
    cors({
      origin: (origin) => (ctx.corsOrigins.includes(origin) ? origin : null),
      credentials: true,
      allowHeaders: ['Content-Type', 'Authorization'],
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

  app.onError((err, c) => {
    if (err instanceof ZodError) {
      return c.json({ error: { code: 'invalid_request', message: 'Ungültige Eingabe', details: err.flatten() } }, 400);
    }
    if (err instanceof AuthError || err instanceof GameError) {
      return c.json({ error: { code: err.code, message: err.message } }, (STATUS[err.code] ?? 400) as 400);
    }
    console.error(err);
    return c.json({ error: { code: 'internal', message: 'Interner Fehler' } }, 500);
  });

  app.notFound((c) => c.json({ error: { code: 'not_found', message: 'Nicht gefunden' } }, 404));

  app.get('/api/health', (c) => c.json({ ok: true }));

  // --- Konto und Anmeldung -------------------------------------------------

  app.post('/api/guest', async (c) => {
    const existing = c.get('account');
    if (existing) return c.json({ account: publicAccount(existing), sessionToken: c.get('token') });
    const { account, sessionToken } = await createGuest(ctx.auth, {
      ip: clientIp(c),
      userAgent: c.req.header('user-agent'),
    });
    startSession(c, sessionToken, ctx.auth.config.guestSessionTtlDays);
    return c.json({ account: publicAccount(account), sessionToken }, 201);
  });

  app.post('/api/auth/request', async (c) => {
    const { email } = await json(c, z.object({ email: z.string().max(254) }));
    const current = c.get('account');
    await requestLogin(ctx.auth, {
      email,
      ip: clientIp(c),
      guestAccountId: current?.isGuest ? current.id : undefined,
    });
    return c.json({ ok: true });
  });

  const loginResponse = (c: Context, r: Awaited<ReturnType<typeof redeemLink>>) => {
    startSession(c, r.sessionToken, ctx.auth.config.sessionTtlDays);
    return c.json({
      account: publicAccount(r.account),
      sessionToken: r.sessionToken,
      created: r.created,
      mergedGuest: r.mergedGuest,
    });
  };

  app.post('/api/auth/verify-link', async (c) => {
    const { token } = await json(c, z.object({ token: z.string().min(10).max(200) }));
    return loginResponse(c, await redeemLink(ctx.auth, { token, userAgent: c.req.header('user-agent') }));
  });

  app.post('/api/auth/verify-code', async (c) => {
    const { email, code } = await json(c, z.object({ email: z.string().max(254), code: z.string().max(20) }));
    return loginResponse(c, await redeemCode(ctx.auth, { email, code, userAgent: c.req.header('user-agent') }));
  });

  app.post('/api/auth/logout', async (c) => {
    const token = c.get('token');
    if (token) await deleteSession(ctx.auth.db, token);
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  app.get('/api/me', (c) => c.json({ account: publicAccount(requireAccount(c)) }));

  app.patch('/api/me', async (c) => {
    const account = requireAccount(c);
    const { nickname } = await json(c, z.object({ nickname: z.string().max(60) }));
    const updated = await changeNickname(ctx.auth.db, account.id, nickname, { allowReserved: account.isAdmin });
    return c.json({ account: publicAccount(updated) });
  });

  // --- Blockieren -------------------------------------------------------------

  app.post('/api/blocks/:accountId', async (c) => {
    const account = requireAccount(c);
    const target = z.string().uuid().parse(c.req.param('accountId'));
    if (target === account.id) throw new GameError('rule_violation', 'Du kannst dich nicht selbst blockieren');
    await ctx.auth.db.query(
      'INSERT INTO blocks (blocker_id, blocked_id, created_at) SELECT $1, id, $3 FROM accounts WHERE id = $2 ON CONFLICT DO NOTHING',
      [account.id, target, now()],
    );
    return c.json({ ok: true });
  });

  app.delete('/api/blocks/:accountId', async (c) => {
    const account = requireAccount(c);
    const target = z.string().uuid().parse(c.req.param('accountId'));
    await ctx.auth.db.query('DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2', [account.id, target]);
    return c.json({ ok: true });
  });

  // --- Einladungen -------------------------------------------------------------

  app.get('/api/invites/:code', async (c) => {
    const info = await getInvite(ctx.games, c.req.param('code'));
    return c.json({ creator: { nickname: info.creator.nickname, avatar: info.creator.avatar }, expired: info.expired });
  });

  app.post('/api/invites/:code/join', async (c) => {
    const account = requireAccount(c);
    return c.json(await joinFriendGame(ctx.games, c.req.param('code'), account.id));
  });

  // --- Partien -------------------------------------------------------------

  app.get('/api/games', async (c) => c.json({ games: await listGames(ctx.games, requireAccount(c).id) }));

  app.post('/api/games', async (c) => c.json(await createFriendGame(ctx.games, requireAccount(c).id), 201));

  const gameId = (c: Context) => z.string().uuid().parse(c.req.param('id'));

  app.get('/api/games/:id', async (c) => c.json(await getGame(ctx.games, gameId(c), requireAccount(c).id)));

  app.delete('/api/games/:id', async (c) => {
    await cancelWaitingGame(ctx.games, gameId(c), requireAccount(c).id);
    return c.json({ ok: true });
  });

  app.post('/api/games/:id/category', async (c) => {
    const { categoryId } = await json(c, z.object({ categoryId: z.string().max(60) }));
    return c.json(await chooseCategory(ctx.games, gameId(c), requireAccount(c).id, categoryId));
  });

  app.get('/api/games/:id/question', async (c) =>
    c.json(await getCurrentQuestion(ctx.games, gameId(c), requireAccount(c).id)),
  );

  app.post('/api/games/:id/answer', async (c) => {
    const { choice } = await json(c, z.object({ choice: z.number().int().min(0).max(3).nullable() }));
    return c.json(await submitAnswer(ctx.games, gameId(c), requireAccount(c).id, choice));
  });

  app.post('/api/games/:id/forfeit', async (c) =>
    c.json(await forfeitGame(ctx.games, gameId(c), requireAccount(c).id)),
  );

  // --- Zufallsgegner ---------------------------------------------------------

  app.post('/api/matchmaking', async (c) => c.json(await findRandomOpponent(ctx.games, requireAccount(c).id)));
  app.get('/api/matchmaking', async (c) => c.json(await pollMatch(ctx.games, requireAccount(c).id)));
  app.delete('/api/matchmaking', async (c) => {
    await leaveQueue(ctx.games, requireAccount(c).id);
    return c.json({ ok: true });
  });

  return app;
}
