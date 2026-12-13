import { mergeStreaks } from '@openquiz/core';
import type { AccountTransfer } from '../db/types';
import { lockStreak, saveStreak } from './streak';

/**
 * XP, Partienzahl, Serie und Schutztage gehen auf ein anderes Konto über. Die XP-Ereignisse wandern mit,
 * damit die Wochenrangliste (Summe der Ereignisse) zum XP-Stand passt. Die Serie folgt core `mergeStreaks`.
 */
export const progressAccountTransfer: AccountTransfer = {
  columns: ['xp_events.account_id'],
  async transfer(tx, fromId, toId, today) {
    await saveStreak(tx, toId, mergeStreaks((await lockStreak(tx, toId))!, (await lockStreak(tx, fromId))!, today));
    await tx.query('UPDATE xp_events SET account_id = $2 WHERE account_id = $1', [fromId, toId]);
    await tx.query(
      `UPDATE accounts t
          SET xp = t.xp + f.xp,
              games_played = t.games_played + f.games_played,
              longest_streak = GREATEST(t.longest_streak, f.longest_streak),
              level_seen = GREATEST(t.level_seen, f.level_seen)
         FROM accounts f
        WHERE t.id = $2 AND f.id = $1`,
      [fromId, toId],
    );
  },
};
