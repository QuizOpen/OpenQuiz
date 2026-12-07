import type { AccountTransfer } from '../db/types';

/** Geräte-Abos und Postfach gehen auf ein anderes Konto über: Das Gerät bekommt weiter Benachrichtigungen. */
export const pushAccountTransfer: AccountTransfer = {
  columns: ['push_subscriptions.account_id', 'notifications.account_id'],
  async transfer(tx, fromId, toId) {
    await tx.query('UPDATE push_subscriptions SET account_id = $2 WHERE account_id = $1', [fromId, toId]);
    await tx.query('UPDATE notifications SET account_id = $2 WHERE account_id = $1', [fromId, toId]);
  },
};
