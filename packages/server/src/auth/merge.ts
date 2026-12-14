import type { AccountTransfer, Queryable } from '../db/types';
import { clubAccountTransfer } from '../clubs/accounts';
import { gameAccountTransfer } from '../games/accounts';
import { progressAccountTransfer } from '../progression/accounts';
import { pushAccountTransfer } from '../push/accounts';
import { questionAccountTransfer } from '../questions/accounts';
import { statsAccountTransfer } from '../stats/accounts';

/** Sitzungen des Gastes enden mit ihm; das Gerät meldet sich gerade mit dem Ziel-Konto an. */
const authAccountTransfer: AccountTransfer = {
  columns: ['sessions.account_id', 'login_tokens.merge_guest_id'],
  async transfer(tx, fromId) {
    await tx.query('DELETE FROM sessions WHERE account_id = $1', [fromId]);
    await tx.query('UPDATE login_tokens SET merge_guest_id = NULL WHERE merge_guest_id = $1', [fromId]);
  },
};

/** Jedes Modul, das Zeilen eines Kontos hält, mit seiner Übertragung. */
export const ACCOUNT_TRANSFERS: readonly AccountTransfer[] = [
  authAccountTransfer,
  gameAccountTransfer,
  clubAccountTransfer,
  questionAccountTransfer,
  progressAccountTransfer,
  pushAccountTransfer,
  statsAccountTransfer,
];

/** Übernimmt alles eines Gastes in ein bestehendes Konto und löscht den Gast. */
export async function mergeGuestInto(tx: Queryable, guestId: string, targetId: string, today: string): Promise<void> {
  for (const module of ACCOUNT_TRANSFERS) await module.transfer(tx, guestId, targetId, today);
  await tx.query('DELETE FROM accounts WHERE id = $1', [guestId]);
}
