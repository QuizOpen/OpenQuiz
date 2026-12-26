import { GAME_CONFIG } from '@openquiz/core';
import type { Db } from '../db/types';
import { renderMessage, type Language, type Message } from '../messages';
import type { GameNotificationKind, NotificationEvent, NotificationKind, Notifier } from '../games/types';
import { listSubscriptions } from './subscriptions';
import { knowsKind, unknownKinds, type ChannelSenders, type PushPayload, type Subscription } from './types';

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
  club_invitation: { title: 'Einladung in einen Club', body: '{name} lädt dich in „{club}“ ein.' },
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

  async function gamePayload(accountId: string, gameId: string, kind: GameNotificationKind): Promise<PushPayload> {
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
    return {
      kind,
      gameId,
      name: game.rows[0]?.nickname ?? null,
      url: `/game/${gameId}`,
      title: renderMessage(title, language),
      body: renderMessage(body, language, { name, hours: GAME_CONFIG.lastCallBeforeForfeitHours, days: game.rows[0]?.days ?? 0 }),
    };
  }

  /** In der Sprache des Clubs; `null`, wenn die Einladung inzwischen weg oder abgelehnt ist. */
  async function invitationPayload(invitationId: string): Promise<PushPayload | null> {
    const { rows } = await db.query<{ language: string; club: string; nickname: string }>(
      `SELECT c.language, c.name AS club, a.nickname FROM club_invitations i
         JOIN clubs c ON c.id = i.club_id
         JOIN accounts a ON a.id = i.inviter_id
        WHERE i.id = $1 AND i.declined_at IS NULL`,
      [invitationId],
    );
    const row = rows[0];
    if (!row) return null;
    const language: Language = row.language === 'en' ? 'en' : 'de';
    const { title, body } = TEXTS.club_invitation;
    return {
      kind: 'club_invitation',
      gameId: null,
      name: row.nickname,
      // Die Einladung steht auf der Startseite.
      url: '/',
      title: renderMessage(title, language),
      body: renderMessage(body, language, { name: row.nickname, club: row.club }),
    };
  }

  async function deliver(event: NotificationEvent): Promise<void> {
    // Web-Push bringt seinen Text mit; alle anderen Kanäle brauchen eine App, die die Art kennt.
    const subs = (await listSubscriptions(db, event.accountId)).filter(
      (sub) => sub.channel === 'webpush' || knowsKind(sub.clientVersion, event.kind),
    );
    if (subs.length === 0) return;
    const payload = event.kind === 'club_invitation' ? await invitationPayload(event.invitationId) : await gamePayload(event.accountId, event.gameId, event.kind);
    if (!payload) return;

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
    async notify(event) {
      const invitation = event.kind === 'club_invitation';
      await db.query('INSERT INTO notifications (account_id, kind, game_id, club_invitation_id, created_at) VALUES ($1, $2, $3, $4, $5)', [
        event.accountId,
        event.kind,
        invitation ? null : event.gameId,
        invitation ? event.invitationId : null,
        now(),
      ]);
      const delivery = deliver(event).catch((err) => opts.onError?.(err));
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
  /** Spitzname des Gegners bzw. des Einladenden, für den Text der App; `null`, wenn es das Konto nicht mehr gibt. */
  name: string | null;
  createdAt: Date;
}

/**
 * Neue Benachrichtigungen seit `afterId`; die App merkt sich die größte ID. `version` sagt, welche Arten sie kennt
 * (siehe `knowsKind`); `latestId` zählt auch die übrigen.
 */
export async function listNotifications(
  db: Db,
  accountId: string,
  afterId: number,
  opts: { limit?: number; version?: number } = {},
): Promise<{ items: InboxItem[]; latestId: number }> {
  const { rows } = await db.query<Record<string, any>>(
    `SELECT n.id, n.kind, n.game_id, n.created_at, a.nickname AS name FROM notifications n
       LEFT JOIN games g ON g.id = n.game_id
       LEFT JOIN club_invitations i ON i.id = n.club_invitation_id
       LEFT JOIN accounts a ON a.id = COALESCE(i.inviter_id, CASE WHEN g.player0_id = n.account_id THEN g.player1_id ELSE g.player0_id END)
      WHERE n.account_id = $1 AND n.id > $2 AND n.kind <> ALL($4::text[]) ORDER BY n.id LIMIT $3`,
    [accountId, afterId, Math.min(Math.max(opts.limit ?? 50, 1), 100), unknownKinds(opts.version ?? 1)],
  );
  const latest = await db.query<{ id: number | null }>('SELECT max(id)::int AS id FROM notifications WHERE account_id = $1', [accountId]);
  return {
    items: rows.map((r) => ({ id: Number(r.id), kind: r.kind, gameId: r.game_id ?? null, name: r.name ?? null, createdAt: new Date(r.created_at) })),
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
  opts: { waitMs: number; pollMs?: number; signal?: AbortSignal; version?: number },
): Promise<{ items: InboxItem[]; latestId: number }> {
  const pollMs = opts.pollMs ?? 2000;
  const deadline = Date.now() + opts.waitMs;
  while (!opts.signal?.aborted && Date.now() < deadline) {
    // Nur was auch geliefert wird, beendet das Warten: Sonst fragte eine ältere App in einer Schleife.
    const fresh = await db.query('SELECT 1 FROM notifications WHERE account_id = $1 AND id > $2 AND kind <> ALL($3::text[]) LIMIT 1', [
      accountId,
      afterId,
      unknownKinds(opts.version ?? 1),
    ]);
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
  return listNotifications(db, accountId, afterId, { version: opts.version });
}

export async function purgeNotifications(db: Db, olderThan: Date): Promise<number> {
  return (await db.query('DELETE FROM notifications WHERE created_at < $1', [olderThan])).rowCount;
}
