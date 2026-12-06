import type { NotificationKind } from '../games/types';

export type PushChannel = 'webpush' | 'unifiedpush' | 'fcm';

export interface Subscription {
  id: string;
  accountId: string;
  channel: PushChannel;
  endpoint: string;
  keys: { p256dh: string; auth: string } | null;
}

/** Inhalt einer Benachrichtigung. */
export interface PushPayload {
  kind: NotificationKind;
  gameId: string;
  /** Pfad in der App, z. B. /game/<id>. */
  url: string;
  title: string;
  body: string;
}

/** Ergebnis eines Versands: `gone` bedeutet, das Abo ist ungültig und wird gelöscht. */
export type SendResult = 'ok' | 'gone' | 'error';

export type ChannelSender = (sub: Subscription, payload: PushPayload) => Promise<SendResult>;

export type ChannelSenders = Partial<Record<PushChannel, ChannelSender>>;
