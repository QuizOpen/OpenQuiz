import type { AccountTransfer } from '../db/types';

/**
 * Mitgliedschaften, Gründerrollen und Ergebnisse eines Kontos gehen auf ein anderes über. Sind beide im selben Club,
 * gilt der frühere Beitritt. Ergebnisse der beiden gegeneinander entfallen: Gegen sich selbst punktet niemand.
 */
export const clubAccountTransfer: AccountTransfer = {
  columns: ['clubs.founder_id', 'club_members.account_id', 'club_results.account_id', 'club_results.opponent_id'],
  async transfer(tx, fromId, toId) {
    await tx.query(
      'DELETE FROM club_results WHERE (account_id = $1 AND opponent_id = $2) OR (account_id = $2 AND opponent_id = $1)',
      [fromId, toId],
    );
    await tx.query('UPDATE club_results SET account_id = $2 WHERE account_id = $1', [fromId, toId]);
    await tx.query('UPDATE club_results SET opponent_id = $2 WHERE opponent_id = $1', [fromId, toId]);
    await tx.query(
      `INSERT INTO club_members (club_id, account_id, joined_at)
       SELECT club_id, $2::uuid, joined_at FROM club_members WHERE account_id = $1
       ON CONFLICT (club_id, account_id) DO UPDATE SET joined_at = LEAST(club_members.joined_at, EXCLUDED.joined_at)`,
      [fromId, toId],
    );
    await tx.query('DELETE FROM club_members WHERE account_id = $1', [fromId]);
    await tx.query('UPDATE clubs SET founder_id = $2 WHERE founder_id = $1', [fromId, toId]);
  },
};
