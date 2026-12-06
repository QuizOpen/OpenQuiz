import type { Queryable } from '../db/types';
import { AuthError } from './errors';

/**
 * Zählt Ereignisse pro Schlüssel im Zeitfenster und wirft `rate_limited`,
 * wenn das Limit erreicht ist. Andernfalls wird das Ereignis vermerkt.
 * (Unter extremer Parallelität kann das Limit knapp überschritten werden; für
 * Missbrauchsbremsung ist das ausreichend.)
 */
export async function consume(
  db: Queryable,
  key: string,
  limit: number,
  windowMs: number,
  now: Date,
): Promise<void> {
  const since = new Date(now.getTime() - windowMs);
  const { rows } = await db.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM rate_limit_events WHERE key = $1 AND created_at > $2',
    [key, since],
  );
  if ((rows[0]?.n ?? 0) >= limit) {
    throw new AuthError('rate_limited', 'Zu viele Versuche. Bitte warte etwas und versuche es erneut.');
  }
  await db.query('INSERT INTO rate_limit_events (key, created_at) VALUES ($1, $2)', [key, now]);
}

/** Löscht alte Ereignisse; regelmäßig aufrufen (z. B. stündlich). */
export async function purgeRateLimitEvents(db: Queryable, olderThan: Date): Promise<number> {
  const res = await db.query('DELETE FROM rate_limit_events WHERE created_at < $1', [olderThan]);
  return res.rowCount;
}
