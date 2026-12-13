import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';

/** Ist die Adresse privat, lokal oder sonst nicht aus dem öffentlichen Internet erreichbar? */
export function isPrivateAddress(address: string): boolean {
  const v = isIP(address);
  if (v === 4) {
    const [a, b] = address.split('.').map(Number) as [number, number];
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // CGNAT
      (a === 169 && b === 254) || // Link-Local, u. a. Cloud-Metadaten
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224 // Multicast und reserviert
    );
  }
  if (v === 6) {
    const lower = address.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
    if (mapped) return isPrivateAddress(mapped[1]!);
    return /^f[cd]/.test(lower) || /^fe[89ab]/.test(lower) || lower.startsWith('ff');
  }
  return true; // unbekanntes Format: sicherheitshalber ablehnen
}

export interface SafeNetOptions {
  /** Private Ziele erlauben (z. B. ntfy im eigenen LAN). Standard: nein. */
  allowPrivate?: boolean;
}

/**
 * DNS-Auflösung, die private Adressen ablehnt. Wird direkt beim Verbindungsaufbau benutzt,
 * damit auch „DNS-Rebinding" (erst öffentliche, dann private Antwort) nichts nützt.
 */
export function safeLookup(opts: SafeNetOptions = {}): typeof dnsLookup {
  return ((hostname: string, options: unknown, callback: unknown) => {
    const cb = (typeof options === 'function' ? options : callback) as (
      err: NodeJS.ErrnoException | null,
      address?: string | LookupAddress[],
      family?: number,
    ) => void;
    const lookupOptions = typeof options === 'function' ? {} : (options as object);
    dnsLookup(hostname, { ...lookupOptions, all: true }, (err, addresses) => {
      if (err) return cb(err);
      const list = addresses as LookupAddress[];
      const allowed = opts.allowPrivate ? list : list.filter((a) => !isPrivateAddress(a.address));
      if (allowed.length === 0) {
        const e: NodeJS.ErrnoException = new Error(`Ziel ${hostname} ist nicht erlaubt (private Adresse)`);
        e.code = 'EBLOCKED';
        return cb(e);
      }
      if ((lookupOptions as { all?: boolean }).all) return cb(null, allowed);
      cb(null, allowed[0]!.address, allowed[0]!.family);
    });
  }) as typeof dnsLookup;
}

/** Hostname ohne die eckigen Klammern von IPv6-Adressen. */
function bareHost(url: URL): string {
  return url.hostname.replace(/^\[|\]$/g, '');
}

/** Prüft nur die Form: https, kein Benutzername, vernünftige Länge. */
export function validateEndpointUrl(raw: string, opts: SafeNetOptions = {}): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Ungültige Adresse');
  }
  if (raw.length > 1000) throw new Error('Adresse zu lang');
  if (url.username || url.password) throw new Error('Adresse darf keine Zugangsdaten enthalten');
  const allowHttp = opts.allowPrivate && url.protocol === 'http:';
  if (url.protocol !== 'https:' && !allowHttp) throw new Error('Nur https-Adressen sind erlaubt');
  if (isIP(bareHost(url)) && isPrivateAddress(bareHost(url)) && !opts.allowPrivate) {
    throw new Error('Diese Adresse ist nicht erlaubt');
  }
  return url;
}

/**
 * POST an eine nutzerdefinierte Adresse, ohne Weiterleitungen. Nur der Status zählt: die Antwort wird nicht gelesen,
 * und `timeoutMs` gilt für die ganze Anfrage. Ein fremder Server kann so weder Speicher füllen noch die
 * Verbindung offen halten.
 */
export function postSafe(
  url: URL,
  body: string | Buffer,
  headers: Record<string, string | number>,
  opts: SafeNetOptions & { timeoutMs?: number } = {},
): Promise<{ status: number }> {
  return new Promise((resolve, reject) => {
    // Bei IP-Adressen im URL findet kein DNS-Lookup statt, daher hier direkt prüfen.
    const host = bareHost(url);
    if (!opts.allowPrivate && isIP(host) && isPrivateAddress(host)) {
      const e: NodeJS.ErrnoException = new Error(`Ziel ${host} ist nicht erlaubt (private Adresse)`);
      e.code = 'EBLOCKED';
      return reject(e);
    }
    const lookup = safeLookup(opts);
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.request(
      url,
      // `agent: false`: jede Anfrage baut ihre eigene Verbindung auf, damit `lookup` jedes Mal prüft.
      { method: 'POST', headers: { 'content-length': Buffer.byteLength(body), ...headers }, lookup, agent: false },
      (res: http.IncomingMessage) => {
        resolve({ status: res.statusCode ?? 0 });
        res.destroy();
      },
    );
    // Kein Leerlauf-Zeitlimit (`timeout`): das setzt jedes einzelne Byte zurück.
    const deadline = setTimeout(() => req.destroy(new Error('Zeitüberschreitung')), opts.timeoutMs ?? 10_000);
    req.on('close', () => clearTimeout(deadline));
    req.on('error', reject);
    req.end(body);
  });
}
