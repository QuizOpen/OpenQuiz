import { mergeStreaks, type StreakState } from '@openquiz/core';
import type { AccountTransfer, Queryable } from '../db/types';

async function loadStreak(tx: Queryable, id: string): Promise<StreakState> {
  const { rows } = await tx.query<{ streak_days: number; last_played_on: string | null; streak_shields: number }>(
    'SELECT streak_days, last_played_on::text AS last_played_on, streak_shields FROM accounts WHERE id = $1 FOR UPDATE',
    [id],
  );
  const row = rows[0]!;
  return { streakDays: row.streak_days, lastPlayedOn: row.last_played_on, shields: row.streak_shields };
}

/**
 * XP, Partienzahl, Serie und Schutztage gehen auf ein anderes Konto über. Die XP-Ereignisse wandern mit,
 * damit die Wochenrangliste (Summe der Ereignisse) zum XP-Stand passt. Die Serie folgt core `mergeStreaks`.
 */
export const progressAccountTransfer: AccountTransfer = {
  columns: ['xp_events.account_id'],
  async transfer(tx, fromId, toId, today) {
    const streak = mergeStreaks(await loadStreak(tx, toId), await loadStreak(tx, fromId), today);
    await tx.query('UPDATE accounts SET streak_days = $2, last_played_on = $3, streak_shields = $4 WHERE id = $1', [
      toId,
      streak.streakDays,
      streak.lastPlayedOn,
      streak.shields,
    ]);
    await tx.query('UPDATE xp_events SET account_id = $2 WHERE account_id = $1', [fromId, toId]);
    await tx.query(
      `UPDATE accounts t
          SET xp = t.xp + f.xp,
              games_played = t.games_played + f.games_played
         FROM accounts f
        WHERE t.id = $2 AND f.id = $1`,
      [fromId, toId],
    );
  },
};
