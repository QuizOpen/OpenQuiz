import {
  DEFAULT_TIME_ZONE,
  dayKey,
  streakBonus,
  updateStreak,
  xpForGame,
  type GameOutcome,
  type GameState,
} from '@openquiz/core';
import type { Queryable } from '../db/types';

export type XpReason = 'game' | 'streak' | 'contribution' | 'correction';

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

/**
 * Nach Partieende: XP für beide Spieler und die Tagesserie.
 * Wer aufgegeben hat oder durch Verfall verloren hat, bekommt weder XP noch Serie.
 */
export async function settleGameProgress(
  tx: Queryable,
  gameId: string,
  state: GameState,
  now: Date,
  timeZone: string = DEFAULT_TIME_ZONE,
): Promise<void> {
  const forfeited = state.status === 'forfeited';
  const today = dayKey(now, timeZone);
  for (const slot of [0, 1] as const) {
    const accountId = state.players[slot];
    const outcome: GameOutcome = state.winner === 'draw' ? 'draw' : state.winner === slot ? 'win' : 'loss';
    const abandoned = forfeited && state.forfeitedBy === slot;
    const exists = await tx.query<{ streak_days: number; last_played_on: string | null }>(
      'SELECT streak_days, last_played_on::text AS last_played_on FROM accounts WHERE id = $1 AND deleted_at IS NULL FOR UPDATE',
      [accountId],
    );
    const row = exists.rows[0];
    if (!row) continue; // Konto wurde inzwischen gelöscht

    await awardXp(tx, accountId, xpForGame(outcome, forfeited), 'game', now, gameId);
    if (abandoned) continue;

    const streak = updateStreak({ streakDays: row.streak_days, lastPlayedOn: row.last_played_on }, today);
    await tx.query('UPDATE accounts SET streak_days = $2, last_played_on = $3 WHERE id = $1', [
      accountId,
      streak.streakDays,
      streak.lastPlayedOn,
    ]);
    if (streak.firstOfDay) await awardXp(tx, accountId, streakBonus(streak.streakDays), 'streak', now, gameId);
  }
}
