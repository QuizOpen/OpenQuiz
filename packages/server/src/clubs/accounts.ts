import type { AccountTransfer } from '../db/types';

/**
 * Mitgliedschaften, Gründerrollen und Ergebnisse eines Kontos gehen auf ein anderes über. Sind beide im selben Club,
 * gilt der frühere Beitritt. Ergebnisse der beiden gegeneinander entfallen: Gegen sich selbst punktet niemand.
 * Einladungen gehen mit, außer die der beiden aneinander und die in einen Club, in dem das Ziel-Konto schon ist.
 */
export const clubAccountTransfer: AccountTransfer = {
  columns: [
    'clubs.founder_id', 'club_members.account_id', 'club_results.account_id', 'club_results.opponent_id',
    'club_invitations.inviter_id', 'club_invitations.invitee_id',
  ],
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
    await tx.query(
      'DELETE FROM club_invitations WHERE (inviter_id = $1 AND invitee_id = $2) OR (inviter_id = $2 AND invitee_id = $1)',
      [fromId, toId],
    );
    await tx.query('UPDATE club_invitations SET inviter_id = $2 WHERE inviter_id = $1', [fromId, toId]);
    // Waren beide in denselben Club eingeladen, bleibt eine Zeile; hat einer abgelehnt, gilt die Absage.
    await tx.query(
      `UPDATE club_invitations t SET declined_at = COALESCE(t.declined_at, f.declined_at)
         FROM club_invitations f
        WHERE f.invitee_id = $1 AND t.invitee_id = $2 AND t.club_id = f.club_id`,
      [fromId, toId],
    );
    await tx.query(
      `UPDATE club_invitations f SET invitee_id = $2
        WHERE f.invitee_id = $1
          AND NOT EXISTS (SELECT 1 FROM club_invitations t WHERE t.club_id = f.club_id AND t.invitee_id = $2)`,
      [fromId, toId],
    );
    await tx.query('DELETE FROM club_invitations WHERE invitee_id = $1', [fromId]);
    await tx.query(
      `DELETE FROM club_invitations i
        USING club_members m WHERE m.club_id = i.club_id AND m.account_id = i.invitee_id AND i.invitee_id = $1`,
      [toId],
    );
  },
};
