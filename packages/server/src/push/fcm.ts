import { createSign } from 'node:crypto';
import type { ChannelSender } from './types';

export interface FcmServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

/** Liest das Dienstkonto aus FCM_SERVICE_ACCOUNT (JSON oder Pfad zur Datei). */
export function parseServiceAccount(json: string): FcmServiceAccount {
  const parsed = JSON.parse(json) as Partial<FcmServiceAccount>;
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error('FCM-Dienstkonto unvollständig (project_id, client_email, private_key)');
  }
  return parsed as FcmServiceAccount;
}

const b64url = (input: Buffer | string) => Buffer.from(input).toString('base64url');

/** Signiertes JWT für den OAuth-Austausch (Google-Dienstkonto, RS256). */
export function signServiceAccountJwt(sa: FcmServiceAccount, nowSeconds: number): string {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  );
  const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(sa.private_key);
  return `${header}.${claims}.${b64url(signature)}`;
}

export interface FcmOptions {
  serviceAccount: FcmServiceAccount;
  fetch?: typeof fetch;
  now?: () => number;
}

/**
 * FCM über die HTTP-v1-Schnittstelle, ohne Firebase-SDK. Es werden nur Datennachrichten gesendet
 * (Art, Partie und Spitzname des Gegners bzw. Einladenden); die App baut den Text selbst. Den Spitznamen kann
 * Google lesen, sonst geht kein Klartext dorthin.
 * Dieser Kanal ist optional und wird nur für die `play`-Variante der App gebraucht.
 */
export function createFcmSender(opts: FcmOptions): ChannelSender {
  const doFetch = opts.fetch ?? fetch;
  const clock = opts.now ?? Date.now;
  let cached: { token: string; expiresAt: number } | null = null;

  async function accessToken(): Promise<string> {
    if (cached && cached.expiresAt > clock() + 60_000) return cached.token;
    const assertion = signServiceAccountJwt(opts.serviceAccount, Math.floor(clock() / 1000));
    const res = await doFetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    });
    if (!res.ok) throw new Error(`FCM-Anmeldung fehlgeschlagen (${res.status})`);
    const json = (await res.json()) as { access_token: string; expires_in: number };
    cached = { token: json.access_token, expiresAt: clock() + json.expires_in * 1000 };
    return cached.token;
  }

  return async (sub, payload) => {
    try {
      const res = await doFetch(`https://fcm.googleapis.com/v1/projects/${opts.serviceAccount.project_id}/messages:send`, {
        method: 'POST',
        headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          message: {
            token: sub.endpoint,
            data: { k: payload.kind, ...(payload.gameId ? { g: payload.gameId } : {}), ...(payload.name ? { n: payload.name } : {}) },
            android: { priority: 'HIGH', ttl: '86400s' },
          },
        }),
      });
      if (res.ok) return 'ok';
      if (res.status === 404 || res.status === 400) {
        // UNREGISTERED / INVALID_ARGUMENT beim Token: Gerät gibt es nicht mehr.
        const text = await res.text();
        if (/UNREGISTERED|NOT_FOUND|INVALID_ARGUMENT/.test(text)) return 'gone';
      }
      if (res.status === 401) cached = null;
      return 'error';
    } catch {
      return 'error';
    }
  };
}
