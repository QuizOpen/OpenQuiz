import type { Queryable } from '../db/types';

export type XpReason = 'game' | 'streak' | 'contribution' | 'correction' | 'mastery';

/** Vergibt XP und hält das Ereignis fest. */
export async function awardXp(
  tx: Queryable,
  accountId: string,
  amount: number,
  reason: XpReason,
  now: Date,
  gameId: string | null = null,
): Promise<void> {
  if (amount <= 0) return;
  await tx.query(
    'INSERT INTO xp_events (account_id, amount, reason, game_id, created_at) VALUES ($1, $2, $3, $4, $5)',
    [accountId, amount, reason, gameId, now],
  );
  await tx.query('UPDATE accounts SET xp = xp + $2 WHERE id = $1', [accountId, amount]);
}
