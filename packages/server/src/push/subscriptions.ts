import { sha256 } from '../auth/tokens';
import type { Queryable } from '../db/types';
import { DomainError } from '../errors';
import type { Message, MessageParams } from '../messages';
import { validateEndpointUrl, type SafeNetOptions } from './net';
import type { PushChannel, Subscription } from './types';

export class PushError extends DomainError<'invalid_input' | 'limit_reached'> {
  constructor(code: 'invalid_input' | 'limit_reached', message: Message, params?: MessageParams) {
    super(code, message, params);
    this.name = 'PushError';
  }
}

const MAX_PER_ACCOUNT = 10;
const CHANNELS: PushChannel[] = ['webpush', 'unifiedpush', 'fcm'];

export interface SubscribeInput {
  channel: PushChannel;
  endpoint: string;
  keys?: { p256dh: string; auth: string } | null;
  /** Meldet die Android-App mit ihrem Token; ohne Angabe gilt Version 1. */
  version?: number;
}

/**
 * Meldet ein Gerät für Benachrichtigungen an (oder aktualisiert die Zuordnung).
 * `sessionToken` ist die Sitzung des Geräts; meldet es sich mit ihr ab, endet auch das Abo.
 */
export async function addSubscription(
  db: Queryable,
  accountId: string,
  input: SubscribeInput,
  now: Date,
  net: SafeNetOptions = {},
  sessionToken: string | null = null,
): Promise<void> {
  if (!CHANNELS.includes(input.channel)) throw new PushError('invalid_input', 'Unbekannter Kanal');
  if (input.channel === 'fcm') {
    if (!input.endpoint || input.endpoint.length > 4096) throw new PushError('invalid_input', 'Ungültiges Token');
  } else {
    try {
      validateEndpointUrl(input.endpoint, input.channel === 'unifiedpush' ? net : {});
    } catch {
      // Die Einzelheiten (https, private Adresse …) betreffen den Push-Dienst, nicht den Spieler.
      throw new PushError('invalid_input', 'Diese Adresse ist für Benachrichtigungen nicht erlaubt');
    }
  }
  if (input.channel === 'webpush' && (!input.keys?.p256dh || !input.keys?.auth)) {
    throw new PushError('invalid_input', 'Schlüssel für Web-Push fehlen');
  }

  const count = await db.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM push_subscriptions WHERE account_id = $1 AND NOT (channel = $2 AND endpoint = $3)',
    [accountId, input.channel, input.endpoint],
  );
  if ((count.rows[0]?.n ?? 0) >= MAX_PER_ACCOUNT) {
    throw new PushError('limit_reached', 'Höchstens {limit} Geräte pro Konto', { limit: MAX_PER_ACCOUNT });
  }
  // Ein Gerät kann nur zu einem Konto gehören: bei neuem Login wechselt die Zuordnung.
  await db.query(
    `INSERT INTO push_subscriptions (account_id, channel, endpoint, keys, created_at, session_hash, client_version)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)
     ON CONFLICT (channel, endpoint) DO UPDATE
       SET account_id = EXCLUDED.account_id, keys = EXCLUDED.keys, session_hash = EXCLUDED.session_hash,
           client_version = EXCLUDED.client_version`,
    [
      accountId,
      input.channel,
      input.endpoint,
      input.keys ? JSON.stringify(input.keys) : null,
      now,
      sessionToken ? sha256(sessionToken) : null,
      input.version ?? 1,
    ],
  );
}

/** Beim Abmelden: Das Gerät dieser Sitzung bekommt keine Benachrichtigungen mehr, andere Geräte des Kontos weiterhin. */
export async function removeSessionSubscriptions(db: Queryable, sessionToken: string): Promise<void> {
  await db.query('DELETE FROM push_subscriptions WHERE session_hash = $1', [sha256(sessionToken)]);
}

export async function removeSubscription(db: Queryable, accountId: string, channel: PushChannel, endpoint: string): Promise<void> {
  await db.query('DELETE FROM push_subscriptions WHERE account_id = $1 AND channel = $2 AND endpoint = $3', [
    accountId,
    channel,
    endpoint,
  ]);
}

export async function listSubscriptions(db: Queryable, accountId: string): Promise<Subscription[]> {
  const { rows } = await db.query<Record<string, any>>(
    'SELECT id, account_id, channel, endpoint, keys, client_version FROM push_subscriptions WHERE account_id = $1',
    [accountId],
  );
  return rows.map((r) => ({ id: r.id, accountId: r.account_id, channel: r.channel, endpoint: r.endpoint, keys: r.keys ?? null, clientVersion: r.client_version }));
}
