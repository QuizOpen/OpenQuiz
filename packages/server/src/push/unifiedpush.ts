import { postSafe, validateEndpointUrl, type SafeNetOptions } from './net';
import type { ChannelSender } from './types';

/**
 * UnifiedPush: ein einfacher HTTP-POST an die Adresse, die der Verteiler (z. B. ntfy) der App gegeben hat.
 * Der Inhalt läuft über fremde Server und bleibt deshalb minimal: nur Art und Partie, kein Klartext mit Namen.
 */
export function createUnifiedPushSender(opts: SafeNetOptions = {}): ChannelSender {
  return async (sub, payload) => {
    try {
      const url = validateEndpointUrl(sub.endpoint, opts);
      const body = JSON.stringify({ k: payload.kind, g: payload.gameId, t: 'OpenQuiz', b: payload.gameId ? 'Du bist dran' : payload.title });
      const { status } = await postSafe(url, body, { 'content-type': 'application/json' }, opts);
      if (status >= 200 && status < 300) return 'ok';
      return status === 404 || status === 410 ? 'gone' : 'error';
    } catch {
      return 'error';
    }
  };
}
