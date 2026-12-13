import { dayKey, flameDays, streakBonus, streakStatus, updateStreak, type StreakState } from '@openquiz/core';
import type { Queryable } from '../db/types';
import { awardXp } from './xp';

/** Die Spalten der Serie eines Kontos, wie sie `streakOf` liest. */
export interface StreakRow {
  streak_days: number;
  last_played_on: string | null;
  streak_shields: number;
  streak_bridged: string[];
}

const STREAK_COLUMNS = 'streak_days, last_played_on::text AS last_played_on, streak_shields, streak_bridged::text[] AS streak_bridged';

export const streakOf = (row: StreakRow): StreakState => ({
  streakDays: row.streak_days,
  lastPlayedOn: row.last_played_on,
  shields: row.streak_shields,
  bridged: row.streak_bridged,
});

export async function lockStreak(tx: Queryable, accountId: string): Promise<StreakState | null> {
  // `FOR NO KEY UPDATE` sperrt gegen eine zweite Antwort, ohne mit Fremdschlüssel-Sperren anzustoßen.
  const { rows } = await tx.query<StreakRow>(
    `SELECT ${STREAK_COLUMNS} FROM accounts WHERE id = $1 AND deleted_at IS NULL FOR NO KEY UPDATE`,
    [accountId],
  );
  return rows[0] ? streakOf(rows[0]) : null;
}

/** Speichert die Serie; die längste wächst mit. */
export async function saveStreak(tx: Queryable, accountId: string, streak: StreakState): Promise<void> {
  await tx.query(
    `UPDATE accounts SET streak_days = $2, last_played_on = $3, streak_shields = $4, streak_bridged = $5::date[],
            longest_streak = GREATEST(longest_streak, $2) WHERE id = $1`,
    [accountId, streak.streakDays, streak.lastPlayedOn, streak.shields, streak.bridged],
  );
}

/**
 * Vermerkt, dass ein Spieler heute selbst eine Antwort gewählt hat: Serie und Schutztage folgen core
 * `updateStreak`, bei der ersten Antwort des Tages gibt es den Serien-Bonus. Er gehört zum Tag, nicht zur Partie.
 */
export async function recordStreakDay(tx: Queryable, accountId: string, now: Date, timeZone: string): Promise<void> {
  const state = await lockStreak(tx, accountId);
  if (!state) return;
  const { firstOfDay, ...next } = updateStreak(state, dayKey(now, timeZone));
  if (!firstOfDay) return;
  await saveStreak(tx, accountId, next);
  await awardXp(tx, accountId, streakBonus(next.streakDays), 'streak', now);
}

export async function setStreakWarning(db: Queryable, accountId: string, on: boolean): Promise<void> {
  await db.query('UPDATE accounts SET streak_warning = $2 WHERE id = $1', [accountId, on]);
}

// --- Flamme: was andere von einer Serie sehen ---------------------------------

/** Spalten der Tabelle `alias` für `flameOf`; `prefix` hält sie von gleichnamigen auseinander. */
export const flameColumns = (alias: string, prefix = ''): string =>
  `${alias}.streak_days AS ${prefix}streak_days, ${alias}.last_played_on::text AS ${prefix}last_played_on, ${alias}.streak_shields AS ${prefix}streak_shields`;

/** Serientage, wenn am Tag `today` eine Flamme brennt, sonst 0. */
export function flameOf(row: Record<string, any>, today: string, prefix = ''): number {
  const state = { streakDays: row[`${prefix}streak_days`], lastPlayedOn: row[`${prefix}last_played_on`], shields: row[`${prefix}streak_shields`] };
  return flameDays(streakStatus(state, today).streakDays);
}
