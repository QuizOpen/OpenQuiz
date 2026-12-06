import { createRequire } from 'node:module';
import type * as WebPush from 'web-push';
import { safeAgent, validateEndpointUrl, type SafeNetOptions } from './net';
import type { ChannelSender } from './types';

// `web-push` ist CommonJS; per require funktioniert es unter Node-ESM, tsx und vitest gleichermaßen.
const webpush = createRequire(import.meta.url)('web-push') as typeof WebPush;

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  /** Kontakt des Betreibers, z. B. mailto:admin@example.org (Pflicht laut Standard). */
  subject: string;
}

export function vapidFromEnv(env: Record<string, string | undefined>): VapidConfig | null {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = env;
  if (!publicKey || !privateKey) return null;
  if (!subject) throw new Error('VAPID_SUBJECT fehlt (z. B. mailto:betreiber@example.org)');
  return { publicKey, privateKey, subject };
}

export function generateVapidKeys(): { publicKey: string; privateKey: string } {
  return webpush.generateVAPIDKeys();
}

/**
 * Web-Push für die PWA. Der Inhalt ist Ende-zu-Ende verschlüsselt (RFC 8291), deshalb darf er
 * hier ausführlich sein (Name des Gegners).
 */
export function createWebPushSender(vapid: VapidConfig, opts: SafeNetOptions = {}): ChannelSender {
  const agent = safeAgent(opts);
  return async (sub, payload) => {
    if (!sub.keys) return 'gone';
    try {
      // Literale IPs umgehen den DNS-Schutz des Agents, deshalb hier zusätzlich prüfen.
      validateEndpointUrl(sub.endpoint, opts);
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: sub.keys },
        JSON.stringify({ kind: payload.kind, gameId: payload.gameId, url: payload.url, title: payload.title, body: payload.body }),
        {
          vapidDetails: { subject: vapid.subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey },
          TTL: 86_400,
          urgency: 'high',
          timeout: 10_000,
          agent,
        },
      );
      return 'ok';
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      return status === 404 || status === 410 ? 'gone' : 'error';
    }
  };
}
