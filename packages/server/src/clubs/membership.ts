import type { Queryable } from '../db/types';

/**
 * Löst einen Club auf. Erst die Partien aus dem Club sperren: Das Löschen setzt ihr `club_id` auf NULL, und eine
 * gleichzeitig abrechnende Partie hielte sonst ihre Zeile und wartete auf den Club (Deadlock).
 */
export async function deleteClub(tx: Queryable, clubId: string): Promise<void> {
  await tx.query('SELECT 1 FROM games WHERE club_id = $1 ORDER BY id FOR UPDATE', [clubId]);
  await tx.query('DELETE FROM clubs WHERE id = $1', [clubId]);
}

/**
 * Nimmt ein Mitglied aus dem Club. War es der Gründer, folgt das dienstälteste Mitglied, bevorzugt ein registriertes;
 * ein leerer Club verschwindet. Die Ergebnisse bleiben, damit die anderen ihre Punkte behalten.
 */
export async function removeMembership(tx: Queryable, clubId: string, accountId: string): Promise<void> {
  // `FOR NO KEY UPDATE`, damit die Abrechnung einer Partie, die auf den Club verweist, nicht blockiert.
  await tx.query('SELECT 1 FROM clubs WHERE id = $1 FOR NO KEY UPDATE', [clubId]);
  await tx.query('DELETE FROM club_members WHERE club_id = $1 AND account_id = $2', [clubId, accountId]);
  // Offene Einladungen gelten nur, solange der Einladende dabei ist. Abgelehnte bleiben, sonst könnte man erneut fragen.
  await tx.query('DELETE FROM club_invitations WHERE club_id = $1 AND inviter_id = $2 AND declined_at IS NULL', [clubId, accountId]);
  const next = await tx.query<{ account_id: string }>(
    `SELECT m.account_id FROM club_members m JOIN accounts a ON a.id = m.account_id
      WHERE m.club_id = $1
      ORDER BY a.is_guest, m.joined_at, m.account_id LIMIT 1`,
    [clubId],
  );
  if (!next.rows[0]) {
    await deleteClub(tx, clubId);
    return;
  }
  await tx.query('UPDATE clubs SET founder_id = $2 WHERE id = $1 AND founder_id = $3', [clubId, next.rows[0].account_id, accountId]);
}

/** Vor dem Löschen eines Kontos: aus allen Clubs austreten und Gründerrollen weitergeben. */
export async function leaveAllClubs(tx: Queryable, accountId: string): Promise<void> {
  const { rows } = await tx.query<{ club_id: string }>(
    'SELECT club_id FROM club_members WHERE account_id = $1 ORDER BY club_id',
    [accountId],
  );
  for (const { club_id } of rows) await removeMembership(tx, club_id, accountId);
}
