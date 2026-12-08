import type { AccountTransfer } from '../db/types';

/** Gegebene Antworten zählen nach der Übernahme für das Ziel-Konto. */
export const statsAccountTransfer: AccountTransfer = {
  columns: ['answer_log.account_id'],
  async transfer(tx, fromId, toId) {
    await tx.query('UPDATE answer_log SET account_id = $2 WHERE account_id = $1', [fromId, toId]);
  },
};
