import type { Db } from '../db/types';
import { renderMessage, type Language, type Message } from '../messages';
import type { NotificationKind, Notifier } from '../games/types';
import { listSubscriptions } from './subscriptions';
import type { ChannelSenders, PushPayload, Subscription } from './types';

export interface NotifierOptions {
  db: Db;
  senders: ChannelSenders;
  now?: () => Date;
  onError?: (err: unknown, sub: Subscription) => void;
}

const TEXTS: Record<NotificationKind, { title: Message; body: Message }> = {
  game_started: { title: 'Es geht los!', body: '{name} hat deine Herausforderung angenommen. Wähle die erste Kategorie.' },
  your_turn: { title: 'Du bist dran', body: '{name} hat gespielt.' },
  reminder: { title: 'Erinnerung', body: '{name} wartet auf deinen Zug.' },
  game_finished: { title: 'Partie beendet', body: 'Sieh dir das Ergebnis gegen {name} an.' },
};

const FALLBACK_NAME: Record<Language, string> = { de: 'Dein Gegner', en: 'Your opponent' };

/**
 * Verteilt Benachrichtigungen: erst ins Postfach (für Polling), dann an alle Geräte des Kontos.
 * Fehlgeschlagene Zustellungen werfen nie; ungültige Abos (`gone`) werden gelöscht.
 */
export function createNotifier(opts: NotifierOptions): Notifier {
  const { db, senders } = opts;
  const now = opts.now ?? (() => new Date());

  return {
    async notify({ accountId, gameId, kind }) {
      await db.query('INSERT INTO notifications (account_id, kind, game_id, created_at) VALUES ($1, $2, $3, $4)', [
        accountId,
        kind,
        gameId,
        now(),
      ]);

      const subs = await listSubscriptions(db, accountId);
      if (subs.length === 0) return;

      // Konten haben keine Sprache; die Partie hat eine, und in ihr spielt der Empfänger gerade.
      const game = await db.query<{ language: string; nickname: string | null }>(
        `SELECT g.language, a.nickname FROM games g
           LEFT JOIN accounts a ON a.id = CASE WHEN g.player0_id = $2 THEN g.player1_id ELSE g.player0_id END
          WHERE g.id = $1`,
        [gameId, accountId],
      );
      const language: Language = game.rows[0]?.language === 'en' ? 'en' : 'de';
      const name = game.rows[0]?.nickname ?? FALLBACK_NAME[language];
      const { title, body } = TEXTS[kind];
      const payload: PushPayload = {
        kind,
        gameId,
        url: `/game/${gameId}`,
        title: renderMessage(title, language),
        body: renderMessage(body, language, { name }),
      };

      await Promise.all(
        subs.map(async (sub) => {
          const send = senders[sub.channel];
          if (!send) return; // Kanal auf dieser Instanz nicht eingerichtet
          try {
            if ((await send(sub, payload)) === 'gone') {
              await db.query('DELETE FROM push_subscriptions WHERE id = $1', [sub.id]);
            }
          } catch (err) {
            opts.onError?.(err, sub);
          }
        }),
      );
    },
  };
}

export interface InboxItem {
  id: number;
  kind: NotificationKind;
  gameId: string | null;
  createdAt: Date;
}

/** Neue Benachrichtigungen seit `afterId`; die App merkt sich die größte ID. */
export async function listNotifications(
  db: Db,
  accountId: string,
  afterId: number,
  limit = 50,
): Promise<{ items: InboxItem[]; latestId: number }> {
  const { rows } = await db.query<Record<string, any>>(
    `SELECT id, kind, game_id, created_at FROM notifications
      WHERE account_id = $1 AND id > $2 ORDER BY id LIMIT $3`,
    [accountId, afterId, Math.min(Math.max(limit, 1), 100)],
  );
  const latest = await db.query<{ id: number | null }>('SELECT max(id)::int AS id FROM notifications WHERE account_id = $1', [accountId]);
  return {
    items: rows.map((r) => ({ id: Number(r.id), kind: r.kind, gameId: r.game_id ?? null, createdAt: new Date(r.created_at) })),
    latestId: latest.rows[0]?.id ?? 0,
  };
}

export async function purgeNotifications(db: Db, olderThan: Date): Promise<number> {
  return (await db.query('DELETE FROM notifications WHERE created_at < $1', [olderThan])).rowCount;
}
