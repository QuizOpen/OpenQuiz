import { dayKey, streakBonus, updateStreak } from '@openquiz/core';
import type { Queryable } from '../db/types';
import { awardXp } from './xp';

/**
 * Vermerkt, dass ein Spieler heute selbst eine Antwort gewählt hat: Serie und Schutztage folgen core
 * `updateStreak`, bei der ersten Antwort des Tages gibt es den Serien-Bonus. Er gehört zum Tag, nicht zur Partie.
 * `FOR NO KEY UPDATE` sperrt die Zeile gegen eine zweite Antwort, ohne mit Fremdschlüssel-Sperren anzustoßen.
 */
export async function recordStreakDay(tx: Queryable, accountId: string, now: Date, timeZone: string): Promise<void> {
  const { rows } = await tx.query<{ streak_days: number; last_played_on: string | null; streak_shields: number }>(
    `SELECT streak_days, last_played_on::text AS last_played_on, streak_shields
       FROM accounts WHERE id = $1 AND deleted_at IS NULL FOR NO KEY UPDATE`,
    [accountId],
  );
  const row = rows[0];
  if (!row) return;
  const { firstOfDay, ...next } = updateStreak(
    { streakDays: row.streak_days, lastPlayedOn: row.last_played_on, shields: row.streak_shields },
    dayKey(now, timeZone),
  );
  if (!firstOfDay) return;
  await tx.query('UPDATE accounts SET streak_days = $2, last_played_on = $3, streak_shields = $4 WHERE id = $1', [
    accountId,
    next.streakDays,
    next.lastPlayedOn,
    next.shields,
  ]);
  await awardXp(tx, accountId, streakBonus(next.streakDays), 'streak', now);
}
