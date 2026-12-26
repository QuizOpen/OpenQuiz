import type { NotificationKind } from '../games/types';

export type PushChannel = 'webpush' | 'unifiedpush' | 'fcm';

export interface Subscription {
  id: string;
  accountId: string;
  channel: PushChannel;
  endpoint: string;
  keys: { p256dh: string; auth: string } | null;
  /** Welche Arten von Benachrichtigungen die App auf dem Gerät kennt, siehe `knowsKind`. */
  clientVersion: number;
}

/** Arten, die eine App erst ab einer Version anzeigen kann. Alles andere kennt sie seit Version 1. */
const SINCE_VERSION: Partial<Record<NotificationKind, number>> = { club_invitation: 2 };

export function knowsKind(version: number, kind: NotificationKind): boolean {
  return version >= (SINCE_VERSION[kind] ?? 1);
}

/** Die Arten, die eine App dieser Version nicht bekommen darf. */
export function unknownKinds(version: number): NotificationKind[] {
  return (Object.keys(SINCE_VERSION) as NotificationKind[]).filter((kind) => !knowsKind(version, kind));
}

/** Inhalt einer Benachrichtigung. */
export interface PushPayload {
  kind: NotificationKind;
  /** `null` bei Benachrichtigungen ohne Partie (Clubeinladung). */
  gameId: string | null;
  /** Spitzname des Gegners bzw. des Einladenden, für Apps, die ihren Text selbst bauen; `null` ohne Konto. */
  name: string | null;
  /** Pfad in der App, z. B. /game/<id>. */
  url: string;
  title: string;
  body: string;
}

/** Ergebnis eines Versands: `gone` bedeutet, das Abo ist ungültig und wird gelöscht. */
export type SendResult = 'ok' | 'gone' | 'error';

export type ChannelSender = (sub: Subscription, payload: PushPayload) => Promise<SendResult>;

export type ChannelSenders = Partial<Record<PushChannel, ChannelSender>>;
