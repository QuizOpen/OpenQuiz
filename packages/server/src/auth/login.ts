import { randomUUID } from 'node:crypto';
import type { Queryable } from '../db/types';
import { ACCOUNT_COLUMNS, mapAccount, type Account } from './account-model';
import { insertAccountWithGeneratedNickname } from './accounts';
import { HOUR, MINUTE, nowOf, type AuthDeps } from './config';
import { AuthError } from './errors';
import { buildLoginEmail } from './mailer';
import { consume } from './rate-limit';
import { createSession } from './sessions';
import { hashCode, newCode, newToken, safeEqual, sha256 } from './tokens';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) {
    throw new AuthError('invalid_email', 'Bitte gib eine gültige E-Mail-Adresse ein');
  }
  return email;
}

export interface RequestLoginInput {
  email: string;
  ip: string;
  /** Eingeloggter Gast, dessen Fortschritt gesichert werden soll. */
  guestAccountId?: string;
  /** Sprache der E-Mail ('de' oder 'en'); Standard Deutsch. */
  language?: string;
}

/**
 * Schickt Magic Link und Code. Die Antwort verrät nicht, ob die Adresse schon ein Konto hat.
 * Nur der jeweils neueste Link bzw. Code bleibt gültig.
 */
export async function requestLogin(deps: AuthDeps, input: RequestLoginInput): Promise<void> {
  const { db, config, mailer } = deps;
  const now = nowOf(deps);
  const email = normalizeEmail(input.email);

  await consume(db, `login:ip:${input.ip}`, config.ipLimitPerHour, HOUR, now);
  await consume(db, `login:email:${email}`, config.emailLimitPerHour, HOUR, now);

  // Ein Gast darf nur gesichert werden, wenn das Konto wirklich ein Gast ist.
  let guestId: string | null = null;
  if (input.guestAccountId) {
    const { rows } = await db.query(
      'SELECT id FROM accounts WHERE id = $1 AND email IS NULL AND deleted_at IS NULL',
      [input.guestAccountId],
    );
    guestId = rows[0]?.id ?? null;
  }

  const id = randomUUID();
  const linkToken = newToken();
  const code = newCode();
  await db.transaction(async (tx) => {
    await tx.query('UPDATE login_tokens SET used_at = $2 WHERE email = $1 AND used_at IS NULL', [email, now]);
    await tx.query(
      `INSERT INTO login_tokens (id, email, link_hash, code_hash, merge_guest_id, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        id,
        email,
        sha256(linkToken),
        hashCode(config.secret, id, code),
        guestId,
        new Date(now.getTime() + config.loginTokenTtlMin * MINUTE),
        now,
      ],
    );
  });

  const link = `${config.baseUrl.replace(/\/$/, '')}/login/verify?token=${encodeURIComponent(linkToken)}`;
  await mailer.send({
    to: email,
    ...buildLoginEmail({ link, code, ttlMinutes: config.loginTokenTtlMin, language: input.language }),
  });
}

export interface LoginResult {
  account: Account;
  sessionToken: string;
  /** Das Konto wurde durch diese Anmeldung neu angelegt oder aus einem Gast gesichert. */
  created: boolean;
  /** Ein Gastkonto wurde in ein bestehendes Konto übernommen. */
  mergedGuest: boolean;
}

interface TokenRow {
  id: string;
  email: string;
  code_hash: string;
  attempts: number;
  merge_guest_id: string | null;
  expires_at: Date;
  used_at: Date | null;
}

/** Löst den Link aus der E-Mail ein (PWA / Browser). */
export async function redeemLink(
  deps: AuthDeps,
  input: { token: string; userAgent?: string },
): Promise<LoginResult> {
  const now = nowOf(deps);
  return deps.db.transaction(async (tx) => {
    const { rows } = await tx.query<TokenRow>(
      'SELECT id, email::text AS email, code_hash, attempts, merge_guest_id, expires_at, used_at FROM login_tokens WHERE link_hash = $1 FOR UPDATE',
      [sha256(input.token)],
    );
    const row = rows[0];
    if (!row || row.used_at) throw new AuthError('invalid_token', 'Dieser Link ist ungültig oder wurde schon benutzt');
    if (new Date(row.expires_at) <= now) throw new AuthError('expired', 'Dieser Link ist abgelaufen');
    return complete(tx, deps, row, now, input.userAgent);
  });
}

/** Löst den 6-stelligen Code ein (APK). Es zählt immer der neueste Code der Adresse. */
export async function redeemCode(
  deps: AuthDeps,
  input: { email: string; code: string; userAgent?: string },
): Promise<LoginResult> {
  const now = nowOf(deps);
  const email = normalizeEmail(input.email);
  const code = input.code.replace(/\s/g, '');
  const { config } = deps;

  // Falsche Versuche müssen auch bestehen bleiben, wenn der Code abgelehnt wird,
  // deshalb zählt die Transaktion nicht zurück: Fehler werden erst danach geworfen.
  const outcome = await deps.db.transaction(async (tx) => {
    const { rows } = await tx.query<TokenRow>(
      `SELECT id, email::text AS email, code_hash, attempts, merge_guest_id, expires_at, used_at
         FROM login_tokens WHERE email = $1 AND used_at IS NULL
        ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [email],
    );
    const row = rows[0];
    if (!row) return { error: new AuthError('invalid_code', 'Der Code ist ungültig') } as const;
    if (new Date(row.expires_at) <= now) return { error: new AuthError('expired', 'Der Code ist abgelaufen') } as const;
    if (row.attempts >= config.maxCodeAttempts) {
      return { error: new AuthError('invalid_code', 'Zu viele falsche Versuche. Fordere einen neuen Code an.') } as const;
    }
    const valid = /^\d{6}$/.test(code) && safeEqual(hashCode(config.secret, row.id, code), row.code_hash);
    if (!valid) {
      await tx.query('UPDATE login_tokens SET attempts = attempts + 1 WHERE id = $1', [row.id]);
      return { error: new AuthError('invalid_code', 'Der Code ist ungültig') } as const;
    }
    return { result: await complete(tx, deps, row, now, input.userAgent) } as const;
  });
  if ('error' in outcome) throw outcome.error;
  return outcome.result;
}

async function complete(
  tx: Queryable,
  deps: AuthDeps,
  token: TokenRow,
  now: Date,
  userAgent?: string,
): Promise<LoginResult> {
  const { config } = deps;
  await tx.query('UPDATE login_tokens SET used_at = $2 WHERE id = $1', [token.id, now]);

  const existingRes = await tx.query(
    `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE email = $1 AND deleted_at IS NULL`,
    [token.email],
  );
  const guestRes = token.merge_guest_id
    ? await tx.query(
        `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = $1 AND email IS NULL AND deleted_at IS NULL`,
        [token.merge_guest_id],
      )
    : { rows: [] as Record<string, any>[] };

  let account: Account;
  let created = false;
  let mergedGuest = false;

  if (existingRes.rows[0]) {
    account = mapAccount(existingRes.rows[0]);
    if (guestRes.rows[0]) {
      await mergeGuestInto(tx, guestRes.rows[0].id, account.id);
      mergedGuest = true;
      // Nach dem Zusammenführen den neuen Stand (XP, Partien, Serie) laden.
      const refreshed = await tx.query(`SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = $1`, [account.id]);
      account = mapAccount(refreshed.rows[0]!);
    }
  } else if (guestRes.rows[0]) {
    // Der Gast wird einfach gesichert: Name, Fortschritt und Partien bleiben unverändert.
    const { rows } = await tx.query(
      `UPDATE accounts SET email = $2 WHERE id = $1 RETURNING ${ACCOUNT_COLUMNS}`,
      [guestRes.rows[0].id, token.email],
    );
    account = mapAccount(rows[0]!);
    created = true;
  } else {
    account = await insertAccountWithGeneratedNickname(tx, token.email, now, deps.rng);
    created = true;
  }

  const sessionToken = await createSession(tx, account.id, now, config.sessionTtlDays, userAgent);
  return { account, sessionToken, created, mergedGuest };
}

/**
 * Übernimmt den Fortschritt eines Gastes in ein bestehendes Konto und löscht den Gast.
 * Partien, in denen beide Konten gegeneinander gespielt haben, bleiben beim Gast und
 * erscheinen danach als „Gelöschter Spieler".
 */
export async function mergeGuestInto(tx: Queryable, guestId: string, targetId: string): Promise<void> {
  // Partien umhängen; der Spielzustand (JSON) enthält die Spieler-IDs, UUIDs sind eindeutig genug zum Ersetzen.
  for (const [col, other] of [['player0_id', 'player1_id'], ['player1_id', 'player0_id']] as const) {
    await tx.query(
      `UPDATE games
          SET ${col} = $2, state = replace(state::text, $1::text, $2::text)::jsonb
        WHERE ${col} = $1 AND ${other} IS DISTINCT FROM $2`,
      [guestId, targetId],
    );
  }
  await tx.query(
    `INSERT INTO seen_questions (account_id, question_id, seen_at)
     SELECT $2, question_id, seen_at FROM seen_questions WHERE account_id = $1
     ON CONFLICT DO NOTHING`,
    [guestId, targetId],
  );
  await tx.query(
    `INSERT INTO question_reports (question_id, reporter_id, reason, created_at)
     SELECT question_id, $2, reason, created_at FROM question_reports WHERE reporter_id = $1
     ON CONFLICT DO NOTHING`,
    [guestId, targetId],
  );
  await tx.query(
    `INSERT INTO blocks (blocker_id, blocked_id, created_at)
     SELECT $2, blocked_id, created_at FROM blocks WHERE blocker_id = $1 AND blocked_id <> $2
     ON CONFLICT DO NOTHING`,
    [guestId, targetId],
  );
  await tx.query(
    `INSERT INTO blocks (blocker_id, blocked_id, created_at)
     SELECT blocker_id, $2, created_at FROM blocks WHERE blocked_id = $1 AND blocker_id <> $2
     ON CONFLICT DO NOTHING`,
    [guestId, targetId],
  );
  await tx.query(
    `UPDATE accounts t
        SET xp = t.xp + g.xp,
            games_played = t.games_played + g.games_played,
            streak_days = GREATEST(t.streak_days, g.streak_days),
            last_played_on = GREATEST(t.last_played_on, g.last_played_on)
       FROM accounts g
      WHERE t.id = $2 AND g.id = $1`,
    [guestId, targetId],
  );
  // Verbleibende Verweise (Partien gegeneinander) setzt der Fremdschlüssel auf NULL.
  await tx.query('DELETE FROM accounts WHERE id = $1', [guestId]);
}

