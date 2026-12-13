import { GAME_CONFIG } from '@openquiz/core';
import type { Db } from '../db/types';
import { renderMessage, type Language, type Message } from '../messages';
import type { NotificationKind, Notifier } from '../games/types';
import { listSubscriptions } from './subscriptions';
import type { ChannelSenders, PushPayload, Subscription } from './types';

export interface NotifierOptions {
  db: Db;
  senders: ChannelSenders;
  now?: () => Date;
  /** Fehler einer Zustellung; `sub` fehlt, wenn es vor dem Senden scheiterte (etwa beim Lesen der Abos). */
  onError?: (err: unknown, sub?: Subscription) => void;
}

export interface BackgroundNotifier extends Notifier {
  /** Wartet, bis alle bisher angestoßenen Zustellungen an die Geräte durch sind (Tests, Herunterfahren). */
  settled(): Promise<void>;
}

const TEXTS: Record<NotificationKind, { title: Message; body: Message }> = {
  game_started: { title: 'Es geht los!', body: 'Du spielst gegen {name}. Wähle die erste Kategorie.' },
  your_turn: { title: 'Du bist dran', body: '{name} hat gespielt.' },
  reminder: { title: 'Erinnerung', body: '{name} wartet auf deinen Zug.' },
  game_finished: { title: 'Partie beendet', body: 'Gewonnen oder verloren? Sieh dir das Ergebnis gegen {name} an.' },
  idle: { title: 'Lange nicht gesehen', body: 'Du bist in deiner Partie gegen {name} am Zug.' },
  last_call: { title: 'Letzte Chance', body: 'Dir bleiben weniger als {hours} Stunden für deinen Zug gegen {name}.' },
  streak: { title: 'Deine Serie wartet', body: '{days} Tage in Folge. Du bist gegen {name} am Zug.' },
};

/** `game_finished` meldet auch den frühen Verfall: Dort gibt es keinen Ausgang, nach dem man fragen könnte. */
const LAPSED_BODY: Message = 'Deine Partie gegen {name} ist verfallen.';

const FALLBACK_NAME: Record<Language, string> = { de: 'Dein Gegner', en: 'Your opponent' };

/**
 * Verteilt Benachrichtigungen: erst ins Postfach (für Polling), dann an alle Geräte des Kontos.
 * `notify` wartet nur auf das Postfach; die Zustellung an die Geräte läuft danach im Hintergrund, denn
 * ein Push-Dienst kann bis zum Timeout (10 s) brauchen, und so lange soll kein Spielzug auf seine Antwort warten.
 * Fehlgeschlagene Zustellungen werfen nie; ungültige Abos (`gone`) werden gelöscht.
 */
export function createNotifier(opts: NotifierOptions): BackgroundNotifier {
  const { db, senders } = opts;
  const now = opts.now ?? (() => new Date());
  const pending = new Set<Promise<void>>();

  async function deliver(accountId: string, gameId: string, kind: NotificationKind): Promise<void> {
    const subs = await listSubscriptions(db, accountId);
    if (subs.length === 0) return;

    // Konten haben keine Sprache; die Partie hat eine, und in ihr spielt der Empfänger gerade.
    const game = await db.query<{ language: string; status: string; nickname: string | null; days: number }>(
      `SELECT g.language, g.status, a.nickname, me.streak_days AS days FROM games g
         JOIN accounts me ON me.id = $2
         LEFT JOIN accounts a ON a.id = CASE WHEN g.player0_id = $2 THEN g.player1_id ELSE g.player0_id END
        WHERE g.id = $1`,
      [gameId, accountId],
    );
    const language: Language = game.rows[0]?.language === 'en' ? 'en' : 'de';
    const name = game.rows[0]?.nickname ?? FALLBACK_NAME[language];
    const { title } = TEXTS[kind];
    const body = kind === 'game_finished' && game.rows[0]?.status === 'cancelled' ? LAPSED_BODY : TEXTS[kind].body;
    const payload: PushPayload = {
      kind,
      gameId,
      url: `/game/${gameId}`,
      title: renderMessage(title, language),
      body: renderMessage(body, language, { name, hours: GAME_CONFIG.lastCallBeforeForfeitHours, days: game.rows[0]?.days ?? 0 }),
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
  }

  return {
    async notify({ accountId, gameId, kind }) {
      await db.query('INSERT INTO notifications (account_id, kind, game_id, created_at) VALUES ($1, $2, $3, $4)', [
        accountId,
        kind,
        gameId,
        now(),
      ]);
      const delivery = deliver(accountId, gameId, kind).catch((err) => opts.onError?.(err));
      pending.add(delivery);
      void delivery.finally(() => pending.delete(delivery));
    },
    async settled() {
      while (pending.size) await Promise.all(pending);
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

/**
 * Wie `listNotifications`, wartet aber bis zu `waitMs`, wenn noch nichts Neues da ist (Long-Polling für den
 * Vordergrunddienst der F-Droid-App). Prüft alle `pollMs` das Postfach, das geht auch über mehrere API-Prozesse hinweg.
 * Ein abgebrochenes `signal` (Verbindung getrennt) beendet das Warten sofort und liefert das leere Ergebnis.
 */
export async function waitForNotifications(
  db: Db,
  accountId: string,
  afterId: number,
  opts: { waitMs: number; pollMs?: number; signal?: AbortSignal },
): Promise<{ items: InboxItem[]; latestId: number }> {
  const pollMs = opts.pollMs ?? 2000;
  const deadline = Date.now() + opts.waitMs;
  while (!opts.signal?.aborted && Date.now() < deadline) {
    const fresh = await db.query('SELECT 1 FROM notifications WHERE account_id = $1 AND id > $2 LIMIT 1', [accountId, afterId]);
    if (fresh.rows.length > 0) break;
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        opts.signal?.removeEventListener('abort', done);
        resolve();
      };
      const timer = setTimeout(done, Math.min(pollMs, Math.max(deadline - Date.now(), 0)));
      opts.signal?.addEventListener('abort', done);
    });
  }
  return listNotifications(db, accountId, afterId);
}

export async function purgeNotifications(db: Db, olderThan: Date): Promise<number> {
  return (await db.query('DELETE FROM notifications WHERE created_at < $1', [olderThan])).rowCount;
}
