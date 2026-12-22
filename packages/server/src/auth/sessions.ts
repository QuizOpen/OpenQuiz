import type { Queryable } from '../db/types';
import { DAY } from './config';
import { ACCOUNT_COLUMNS, mapAccount, type Account } from './account-model';
import { newToken, sha256 } from './tokens';

/** Legt eine Sitzung an und gibt das Klartext-Token zurück; in der Datenbank steht nur der Hash. */
export async function createSession(
  db: Queryable,
  accountId: string,
  now: Date,
  ttlDays: number,
  userAgent?: string,
): Promise<string> {
  const token = newToken();
  await db.query(
    `INSERT INTO sessions (account_id, token_hash, user_agent, created_at, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [accountId, sha256(token), userAgent ?? null, now, new Date(now.getTime() + ttlDays * DAY)],
  );
  return token;
}

/**
 * Wie genau `last_seen_at` und `last_active_at` stimmen. Sie dienen dem Aufräumen inaktiver Gäste (Tage) und
 * der Erinnerung an abwesende Spieler (Stunden), deshalb werden sie höchstens so oft geschrieben: Sonst würde
 * jede Anfrage, auch jedes Polling, zu einem UPDATE auf `accounts`.
 */
export const LAST_SEEN_RESOLUTION_MS = 60 * 60_000;

/**
 * Liefert das Konto zur Sitzung oder `null`. Vermerkt nebenbei die letzte Aktivität (gedrosselt) und, sobald sie
 * sich ändern, die `questionTypes`, die die anfragende Oberfläche meldet: Der nächste Partiestart fragt danach.
 * `background`: Die Anfrage kommt von einem Gerät ohne Zutun des Spielers. Dann zählt sie nur für
 * `last_seen_at` (das Konto wird noch benutzt), nicht für `last_active_at` (der Spieler war da), und da sie nicht
 * aus der Oberfläche kommt, sagt sie nichts über die Fragetypen.
 */
export async function getSessionAccount(
  db: Queryable,
  token: string,
  now: Date,
  opts: { background?: boolean; questionTypes?: string[] } = {},
): Promise<Account | null> {
  const { rows } = await db.query(
    `SELECT ${ACCOUNT_COLUMNS}, last_active_at FROM accounts
      WHERE deleted_at IS NULL AND id = (
        SELECT account_id FROM sessions WHERE token_hash = $1 AND expires_at > $2)`,
    [sha256(token), now],
  );
  const row = rows[0];
  if (!row) return null;
  const account = mapAccount(row);
  const types = opts.background ? undefined : opts.questionTypes;
  if (types && types.join() !== account.questionTypes.join()) {
    await db.query('UPDATE accounts SET question_types = $2 WHERE id = $1', [row.id, types]);
    account.questionTypes = types;
  }
  const stale = (at: Date) => now.getTime() - at.getTime() >= LAST_SEEN_RESOLUTION_MS;
  const active = !opts.background && stale(new Date(row.last_active_at));
  if (!active && !stale(account.lastSeenAt)) return account;
  await db.query(
    `UPDATE accounts SET last_seen_at = $2${active ? ', last_active_at = $2' : ''} WHERE id = $1`,
    [row.id, now],
  );
  return { ...account, lastSeenAt: now };
}

export async function deleteSession(db: Queryable, token: string): Promise<void> {
  await db.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
}

export async function deleteAllSessions(db: Queryable, accountId: string): Promise<void> {
  await db.query('DELETE FROM sessions WHERE account_id = $1', [accountId]);
}

/**
 * Löscht abgelaufene Sitzungen und Login-Token; regelmäßig aufrufen (z. B. täglich). Sonst wachsen beide
 * Tabellen mit jeder Anmeldung. Login-Token bleiben einen Tag länger, damit ein zu spät eingegebener
 * Code noch „abgelaufen“ meldet statt „ungültig“.
 */
export async function purgeExpiredLogins(db: Queryable, now: Date): Promise<{ sessions: number; loginTokens: number }> {
  const sessions = await db.query('DELETE FROM sessions WHERE expires_at <= $1', [now]);
  const tokens = await db.query('DELETE FROM login_tokens WHERE expires_at <= $1', [new Date(now.getTime() - DAY)]);
  return { sessions: sessions.rowCount, loginTokens: tokens.rowCount };
}
