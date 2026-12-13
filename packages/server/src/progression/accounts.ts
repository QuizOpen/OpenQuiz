import type { AccountTransfer } from '../db/types';

/**
 * XP, Partienzahl, Serie und Schutztage gehen auf ein anderes Konto über. Die XP-Ereignisse wandern mit,
 * damit die Wochenrangliste (Summe der Ereignisse) zum XP-Stand passt.
 */
export const progressAccountTransfer: AccountTransfer = {
  columns: ['xp_events.account_id'],
  async transfer(tx, fromId, toId) {
    await tx.query('UPDATE xp_events SET account_id = $2 WHERE account_id = $1', [fromId, toId]);
    await tx.query(
      `UPDATE accounts t
          SET xp = t.xp + f.xp,
              games_played = t.games_played + f.games_played,
              streak_days = GREATEST(t.streak_days, f.streak_days),
              last_played_on = GREATEST(t.last_played_on, f.last_played_on),
              streak_shields = GREATEST(t.streak_shields, f.streak_shields)
         FROM accounts f
        WHERE t.id = $2 AND f.id = $1`,
      [fromId, toId],
    );
  },
};
