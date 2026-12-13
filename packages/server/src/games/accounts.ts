import type { AccountTransfer } from '../db/types';

/**
 * Partien, Blockierungen, Freunde, Gegnersuche und persönliche Einladungslinks eines Kontos gehen auf ein anderes über.
 * Die Links des alten Kontos bleiben so gültig und führen zum neuen.
 * Eine Partie gegen sich selbst gibt es nicht: Laufende Partien beider Konten gegeneinander werden gelöscht,
 * beendete bleiben beim alten Konto und zeigen nach dessen Löschung einen gelöschten Gegner.
 */
export const gameAccountTransfer: AccountTransfer = {
  columns: [
    'games.player0_id', 'games.player1_id', 'blocks.blocker_id', 'blocks.blocked_id', 'matchmaking_queue.account_id', 'invite_links.account_id',
    'friends.account_id', 'friends.friend_id',
  ],
  async transfer(tx, fromId, toId) {
    await tx.query(
      `DELETE FROM games
        WHERE status = 'active'
          AND ((player0_id = $1 AND player1_id = $2) OR (player0_id = $2 AND player1_id = $1))`,
      [fromId, toId],
    );
    for (const [slot, col, other] of [[0, 'player0_id', 'player1_id'], [1, 'player1_id', 'player0_id']] as const) {
      await tx.query(
        `UPDATE games
            SET ${col} = $2,
                state = CASE WHEN state ? 'players' THEN jsonb_set(state, '{players,${slot}}', to_jsonb($2::text)) ELSE state END
          WHERE ${col} = $1 AND ${other} IS DISTINCT FROM $2`,
        [fromId, toId],
      );
    }
    await tx.query(
      `INSERT INTO blocks (blocker_id, blocked_id, created_at)
       SELECT $2, blocked_id, created_at FROM blocks WHERE blocker_id = $1 AND blocked_id <> $2
       ON CONFLICT DO NOTHING`,
      [fromId, toId],
    );
    await tx.query(
      `INSERT INTO blocks (blocker_id, blocked_id, created_at)
       SELECT blocker_id, $2, created_at FROM blocks WHERE blocked_id = $1 AND blocker_id <> $2
       ON CONFLICT DO NOTHING`,
      [fromId, toId],
    );
    await tx.query('DELETE FROM blocks WHERE blocker_id = $1 OR blocked_id = $1', [fromId]);
    // Eine laufende Gegnersuche des alten Kontos endet; das neue sucht bei Bedarf selbst.
    await tx.query('DELETE FROM matchmaking_queue WHERE account_id = $1', [fromId]);
    await tx.query('UPDATE invite_links SET account_id = $2 WHERE account_id = $1', [fromId, toId]);
    // Freunde in beide Richtungen übernehmen; das Ziel wird nie sein eigener Freund.
    await tx.query(
      `INSERT INTO friends (account_id, friend_id, created_at)
       SELECT $2, friend_id, created_at FROM friends WHERE account_id = $1 AND friend_id <> $2
       ON CONFLICT DO NOTHING`,
      [fromId, toId],
    );
    await tx.query(
      `INSERT INTO friends (account_id, friend_id, created_at)
       SELECT account_id, $2, created_at FROM friends WHERE friend_id = $1 AND account_id <> $2
       ON CONFLICT DO NOTHING`,
      [fromId, toId],
    );
    await tx.query('DELETE FROM friends WHERE account_id = $1 OR friend_id = $1', [fromId]);
  },
};
