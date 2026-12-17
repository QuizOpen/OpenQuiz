import type { Db } from '../db/types';
import { importQuestions, type ImportFile, type ImportResult } from './import';

/** Kategorie der aktuellen Fragen (KI-erzeugt, zeitlich begrenzt). */
export const NEWS_CATEGORY_ID = 'aktuelles';
/** Weniger frische Fragen als das: Die Kategorie wird in neuen Partien nicht angeboten. */
export const NEWS_MIN_FRESH_QUESTIONS = 50;
/** So lange gilt eine Frage ab dem Datum ihrer Wochenausgabe. */
export const NEWS_LIFETIME_DAYS = 42;

const EDITION_FILE = /^(\d{4}-\d{2}-\d{2})\.json$/;
const MAX_BYTES = 1_000_000;
const TIMEOUT_MS = 20_000;

export type FetchText = (url: string) => Promise<string>;

export interface NewsEditionResult extends Partial<ImportResult> {
  file: string;
  /** Warum die Datei nicht oder nicht ganz übernommen wurde; sie wird beim nächsten Lauf erneut versucht. */
  error?: string;
  /** Die Ausgabe war schon abgelaufen und wurde nicht mehr importiert. */
  expired?: boolean;
}

/** Zeitpunkt, ab dem die Fragen einer Wochenausgabe (Datum `YYYY-MM-DD`) abgelaufen sind. */
export function newsExpiry(edition: string): Date {
  return new Date(Date.parse(`${edition}T00:00:00Z`) + NEWS_LIFETIME_DAYS * 86_400_000);
}

/** Prüft die Adresse der Wochenausgaben: nur https, zum Entwickeln auch http auf dem eigenen Rechner. */
export function parseNewsUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`NEWS_QUESTIONS_URL ist keine gültige Adresse: ${value}`);
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new Error('NEWS_QUESTIONS_URL muss mit https:// beginnen');
  }
  return value.replace(/\/+$/, '');
}

async function fetchLimited(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'follow' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error(`${url}: Datei größer als ${MAX_BYTES} Zeichen`);
  return text;
}

/**
 * Übernimmt alle Wochenausgaben unter `baseUrl`, die diese Datenbank noch nicht kennt. `<baseUrl>/index.json` listet die
 * Dateien (`{"files": ["2026-12-14.json"]}`), jede heißt nach dem Datum ihrer Ausgabe.
 *
 * Jede Datei wird genau einmal übernommen: Danach gehören die Fragen der Datenbank (melden, korrigieren, entfernen),
 * und eine erneut gelesene Datei änderte nichts mehr. Die Fragen sind sofort freigegeben, weil die Ausgabe vorher
 * auf dem Quell-Branch geprüft und gemergt wurde.
 */
export async function importNewsEditions(
  db: Db,
  baseUrl: string,
  opts: { fetchText?: FetchText; now?: () => Date } = {},
): Promise<NewsEditionResult[]> {
  const fetchText = opts.fetchText ?? fetchLimited;
  const now = (opts.now ?? (() => new Date()))();
  const index = JSON.parse(await fetchText(`${baseUrl}/index.json`)) as { files?: unknown };
  if (!Array.isArray(index.files)) throw new Error('index.json: "files" fehlt');
  const files = [...new Set(index.files.filter((f): f is string => typeof f === 'string' && EDITION_FILE.test(f)))].sort();

  const done = new Set(
    (await db.query<{ file: string }>('SELECT file FROM news_editions WHERE finished_at IS NOT NULL')).rows.map((r) => r.file),
  );
  const results: NewsEditionResult[] = [];
  for (const file of files.filter((f) => !done.has(f))) {
    const edition = EDITION_FILE.exec(file)![1]!;
    try {
      results.push(await importEdition(db, file, edition, JSON.parse(await fetchText(`${baseUrl}/${file}`)), now));
    } catch (err) {
      results.push({ file, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return results;
}

async function importEdition(
  db: Db,
  file: string,
  edition: string,
  content: ImportFile & { edition?: string },
  now: Date,
): Promise<NewsEditionResult> {
  if (content.edition !== edition) throw new Error(`${file}: "edition" muss ${edition} sein`);
  if ((content.language ?? 'de') !== 'de') throw new Error(`${file}: Aktuelle Fragen gibt es nur auf Deutsch`);
  if (!Array.isArray(content.questions)) throw new Error(`${file}: "questions" fehlt`);
  if (content.questions.some((q) => q.category !== NEWS_CATEGORY_ID)) {
    throw new Error(`${file}: Jede Frage braucht die Kategorie "${NEWS_CATEGORY_ID}"`);
  }
  const expiresAt = newsExpiry(edition);
  await db.query(
    'INSERT INTO news_editions (file, edition, started_at) VALUES ($1, $2, $3) ON CONFLICT (file) DO NOTHING',
    [file, edition, now],
  );
  // Eine schon abgelaufene Ausgabe wird als erledigt vermerkt, ohne Fragen anzulegen.
  const result: NewsEditionResult & ImportResult = { file, imported: 0, duplicates: 0, invalid: [] };
  if (expiresAt.getTime() <= now.getTime()) {
    result.expired = true;
  } else {
    Object.assign(result, await importQuestions(db, content, { status: 'approved', origin: 'ai', expiresAt, now: () => now }));
  }
  await db.query('UPDATE news_editions SET finished_at = $2, imported = $3 WHERE file = $1', [file, now, result.imported]);
  return result;
}
