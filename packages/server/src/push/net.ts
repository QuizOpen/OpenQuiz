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
  if (v === 6) return isPrivateIPv6(address);
  return true; // unbekanntes Format: sicherheitshalber ablehnen
}

/**
 * Öffentlich ist nur Global Unicast (2000::/3). Verglichen werden die Zahlen, nicht der Text: dieselbe Adresse
 * lässt sich auf viele Arten schreiben (`::ffff:127.0.0.1` macht der URL-Parser zu `::ffff:7f00:1`).
 */
function isPrivateIPv6(address: string): boolean {
  const g = ipv6Groups(address);
  if (!g) return true;
  const zero = (from: number, to: number) => g.slice(from, to).every((x) => x === 0);
  const ipv4At = (i: number) => isPrivateAddress([g[i]! >> 8, g[i]! & 255, g[i + 1]! >> 8, g[i + 1]! & 255].join('.'));
  // IPv4-mapped (::ffff:0:0/96) und NAT64 (64:ff9b::/96, auch die DNS-Antwort auf reinen IPv6-Servern)
  // sowie 6to4 (2002::/16) führen zu der eingebetteten IPv4-Adresse, also entscheidet diese.
  if (zero(0, 5) && g[5] === 0xffff) return ipv4At(6);
  if (g[0] === 0x64 && g[1] === 0xff9b && zero(2, 6)) return ipv4At(6);
  if (g[0] === 0x2002) return ipv4At(1);
  if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo-Tunnel
  return (g[0]! & 0xe000) !== 0x2000;
}

/** Die acht 16-Bit-Gruppen einer IPv6-Adresse, `null` bei Zonen-Angabe (`%eth0`, nur lokal gültig). */
function ipv6Groups(address: string): number[] | null {
  let canonical: string;
  try {
    // Der URL-Parser vereinheitlicht die Schreibweise: hexadezimal, höchstens ein `::`.
    canonical = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  } catch {
    return null;
  }
  const [head, tail] = canonical.split('::').map((part) => (part ? part.split(':').map((x) => parseInt(x, 16)) : []));
  return tail ? [...head!, ...new Array<number>(8 - head!.length - tail.length).fill(0), ...tail] : head!;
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
