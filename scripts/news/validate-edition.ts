// Prüft eine Wochenausgabe der Kategorie „Aktuelles“, bevor sie in den Pull Request kommt (siehe docs/aktuelles.md).
//
//   node scripts/news/validate-edition.ts data/aktuelles/2026-12-14.json
//
// Fehler (Exit-Code 1) sind Verstöße gegen das Format oder gegen Regeln, die der Server ohnehin durchsetzt; Warnungen sind
// Hinweise für die Person, die den Pull Request liest. Die Datei läuft ohne Build unter Node 24 (Typen werden entfernt).
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TOPICS = ['politik', 'wirtschaft', 'sport', 'wissen', 'unterhaltung'] as const;
export type Topic = (typeof TOPICS)[number];

/** Sollanteil je Thema; Abweichungen bis `SHARE_TOLERANCE` sind in Ordnung. */
export const TARGET_SHARE: Record<Topic, number> = { politik: 0.28, wirtschaft: 0.14, sport: 0.14, wissen: 0.1, unterhaltung: 0.34 };
export const SHARE_TOLERANCE = 0.07;
/** Darunter lohnt die Ausgabe nicht: Sechs Wochen mit je 10 Fragen halten die Kategorie über 50 (`NEWS_MIN_FRESH_QUESTIONS`). */
export const MIN_QUESTIONS = 10;
/** Angestrebt; darunter gibt es nur eine Warnung, denn im Zweifel sind weniger Fragen besser als unsichere. */
export const WANTED_QUESTIONS = 45;
export const MAX_QUESTIONS = 120;

/** Nur Seiten, die automatisierte Nutzung nicht ausschließen (geprüft Dezember 2026, siehe docs/aktuelles.md). */
export const ALLOWED_HOSTS = ['deutschlandfunk.de', 'deutschlandfunkkultur.de', 'nachrichtenleicht.de', 'promiflash.de', 'filmstarts.de', 'musikwoche.de', 'sport1.de', 'destatis.de'];

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const SOURCE = new RegExp(`^(.+), (\\d{1,2})\\. (${MONTHS.join('|')}) (\\d{4}) (https://\\S+)$`);
const FILE = /^(\d{4}-\d{2}-\d{2})\.json$/;
const SOURCE_MAX_AGE_DAYS = 14;
/** Themen, die nicht in die Ausgabe gehören; ein Treffer ist nur eine Warnung, entscheiden muss ein Mensch. */
const SENSITIVE = /gerücht|verdacht|ermittl|missbrauch|krebs|schlaganfall|suizid|schwanger|\btot\b|\btote[nr]?\b|gestorben|verstorben|opfer|\bsex|\bkinder?\b/i;

/** Jahreszahlen und Jahrzehnte („1960er“, „70er-Jahren“), an denen man Rückblick-Fragen erkennt. */
const YEAR = /\b(?:1[6-9]|20)\d\d(?=er\b|\b)|\b\d0er(?=-Jahr)/g;

/** Das erste Jahr, das vor dem Vorjahr der Ausgabe liegt, sonst `undefined`. */
function pastYear(text: string, editionYear: number): string | undefined {
  return text.match(YEAR)?.find((y) => Number(y.length === 2 ? `19${y}` : y) < editionYear - 1);
}

export interface EditionQuestion {
  category?: unknown;
  topic?: unknown;
  text?: unknown;
  correct?: unknown;
  wrong?: unknown;
  source?: unknown;
}

export interface Report {
  errors: string[];
  warnings: string[];
  counts: Record<Topic, number>;
}

const clean = (s: unknown) => String(s ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');

/** Prüft den Inhalt einer Ausgabe; `file` ist der Dateiname (`YYYY-MM-DD.json`). */
export function validateEdition(file: string, content: unknown): Report {
  const errors: string[] = [];
  const warnings: string[] = [];
  const counts = Object.fromEntries(TOPICS.map((t) => [t, 0])) as Record<Topic, number>;
  const report = { errors, warnings, counts };
  const match = FILE.exec(file);
  if (!match) return { ...report, errors: [`Dateiname "${file}" muss YYYY-MM-DD.json heißen`] };
  const edition = match[1]!;
  const editionTime = Date.parse(`${edition}T00:00:00Z`);
  if (Number.isNaN(editionTime) || new Date(editionTime).toISOString().slice(0, 10) !== edition) errors.push(`${edition} ist kein Datum`);
  else if (new Date(editionTime).getUTCDay() !== 1) warnings.push(`${edition} ist kein Montag`);

  const c = content as { edition?: unknown; language?: unknown; questions?: unknown };
  if (!c || typeof c !== 'object') return { ...report, errors: [...errors, 'Die Datei ist kein JSON-Objekt'] };
  if (c.edition !== edition) errors.push(`"edition" muss ${edition} sein`);
  if (c.language !== 'de') errors.push('"language" muss "de" sein');
  if (!Array.isArray(c.questions)) return { ...report, errors: [...errors, '"questions" fehlt'] };
  const questions = c.questions as EditionQuestion[];
  if (questions.length < MIN_QUESTIONS || questions.length > MAX_QUESTIONS) {
    errors.push(`${questions.length} Fragen; erlaubt sind ${MIN_QUESTIONS} bis ${MAX_QUESTIONS}`);
  } else if (questions.length < WANTED_QUESTIONS) {
    warnings.push(`Nur ${questions.length} Fragen; angestrebt sind mindestens ${WANTED_QUESTIONS}`);
  }

  const seen = new Set<string>();
  for (const [i, q] of questions.entries()) {
    const at = `#${i + 1}`;
    const text = clean(q.text);
    const err = (m: string) => errors.push(`${at}: ${m}`);
    const warn = (m: string) => warnings.push(`${at}: ${m}`);
    if (q.category !== 'aktuelles') err('"category" muss "aktuelles" sein');
    if (typeof q.topic === 'string' && (TOPICS as readonly string[]).includes(q.topic)) counts[q.topic as Topic]++;
    else err(`"topic" muss eines von ${TOPICS.join(', ')} sein`);
    if (text.length < 10 || text.length > 300) err('Die Frage muss 10 bis 300 Zeichen lang sein');
    else if (!/[?.:…]$/.test(text)) err('Die Frage braucht ein Satzzeichen am Ende');
    if (seen.has(text.toLowerCase())) err('Doppelte Frage');
    seen.add(text.toLowerCase());
    if (!Array.isArray(q.wrong) || q.wrong.length !== 3) err('Es werden genau 3 falsche Antworten benötigt');
    else {
      const answers = [q.correct, ...q.wrong].map(clean);
      if (answers.some((a) => a.length < 1 || a.length > 100)) err('Jede Antwort muss 1 bis 100 Zeichen lang sein');
      if (new Set(answers.map((a) => a.toLowerCase())).size !== 4) err('Die vier Antworten müssen verschieden sein');
      if (answers.some((a) => /^(alle|keine) .*(oben|genannt)/i.test(a))) warn('Antwort „alle/keine der genannten“ vermeiden');
    }
    const source = SOURCE.exec(clean(q.source));
    if (!source) err('"source" muss „Name, 8. Dezember 2026 https://…“ lauten');
    else {
      const [, , day, month, year, url] = source;
      let host = '';
      try {
        host = new URL(url!).hostname.replace(/^www\./, '');
      } catch {
        err('Die Adresse der Quelle ist ungültig');
      }
      if (host && !ALLOWED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) err(`Quelle ${host} steht nicht auf der Liste erlaubter Quellen`);
      const published = Date.UTC(Number(year), MONTHS.indexOf(month!), Number(day));
      if (published > editionTime + 7 * 86_400_000) err('Das Datum der Quelle liegt nach der Ausgabe');
      else if (published < editionTime - SOURCE_MAX_AGE_DAYS * 86_400_000) warn(`Quelle älter als ${SOURCE_MAX_AGE_DAYS} Tage`);
    }
    const year = pastYear(`${text} ${clean(q.correct)}`, new Date(editionTime).getUTCFullYear());
    if (year) warn(`Rückblick (${year})? Nur behalten, wenn die Antwort selbst die Nachricht der Woche ist`);
    if (SENSITIVE.test(text) || SENSITIVE.test(clean(q.correct))) warn('Heikles Stichwort: Gossip-Regeln prüfen');
  }

  const total = questions.length || 1;
  for (const t of TOPICS) {
    const share = counts[t] / total;
    if (Math.abs(share - TARGET_SHARE[t]) > SHARE_TOLERANCE) {
      warnings.push(`Thema ${t}: ${counts[t]} von ${questions.length} (${Math.round(share * 100)} %), Soll ${Math.round(TARGET_SHARE[t] * 100)} % ± ${SHARE_TOLERANCE * 100}`);
    }
  }
  return report;
}

/** Prüft, ob `index.json` die Ausgabe nennt. */
export function validateIndex(file: string, index: unknown): string[] {
  const files = (index as { files?: unknown })?.files;
  if (!Array.isArray(files)) return ['index.json: "files" fehlt'];
  return files.includes(file) ? [] : [`index.json nennt ${file} nicht`];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = process.argv[2];
  if (!path) {
    console.error('Aufruf: node scripts/news/validate-edition.ts <YYYY-MM-DD.json>');
    process.exit(2);
  }
  const file = basename(path);
  const r = validateEdition(file, JSON.parse(readFileSync(path, 'utf8')));
  try {
    r.errors.push(...validateIndex(file, JSON.parse(readFileSync(path.replace(/[^/]*$/, 'index.json'), 'utf8'))));
  } catch {
    r.errors.push('index.json fehlt neben der Ausgabe');
  }
  console.log(`Themen: ${TOPICS.map((t) => `${t} ${r.counts[t]}`).join(', ')}`);
  for (const w of r.warnings) console.log(`Warnung ${w}`);
  for (const e of r.errors) console.log(`Fehler ${e}`);
  console.log(`${r.errors.length} Fehler, ${r.warnings.length} Warnungen`);
  process.exitCode = r.errors.length ? 1 : 0;
}
