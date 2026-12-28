import type { ApiOutput } from './api';

/** Statistik einer Frage, wie die API sie liefert (aktuelle Fassung und alle Fassungen). */
export type QuestionStats = NonNullable<ApiOutput<'GET', '/admin/questions'>['questions'][number]['stats']>;

/** Anteil als ganze Prozent, z. B. „67 %“; ohne Wert „–“. */
export const pct = (x: number | null | undefined): string => (x === null || x === undefined ? '–' : `${Math.round(x * 100)} %`);

/**
 * Anzahl zum Überfliegen: bis 9999 genau, darüber „32K“ bzw. „1,2 Mio.“ (englisch „1.2M“). Eigene Regel, weil
 * `Intl` im Deutschen Tausender nicht abkürzt.
 */
export function shortCount(n: number, lang: string, decimals = 1): string {
  if (n < 10_000) return String(n);
  const millions = Math.round(n / 1000) >= 1000;
  const value = n / (millions ? 1_000_000 : 1000);
  const text = value.toLocaleString(lang, { maximumFractionDigits: value < 100 ? decimals : 0 });
  return `${text}${millions ? (lang === 'de' ? ' Mio.' : 'M') : 'K'}`;
}

/** Antworten je Frage; ohne Fragen im Spiel gibt es keinen Wert. */
export const perQuestion = (c: { answers: number; questions: number }): number | null => (c.questions ? c.answers / c.questions : null);

/** Mittelwert ohne Nachkommastellen; was kleiner als 1, aber nicht null ist, steht als „<1“ da. */
export function average(x: number | null, lang: string): string {
  if (x === null) return '–';
  if (x > 0 && x < 1) return '<1';
  return shortCount(Math.round(x), lang, 0);
}

/** Trennschärfe in Prozentpunkten mit Vorzeichen, z. B. „+12“. */
export const points = (d: number): string => {
  const n = Math.round(d * 100);
  return n > 0 ? `+${n}` : String(n);
};

export type TopPlayer = ApiOutput<'GET', '/admin/stats/overview'>['topPlayers'][number];
export type PlayerSortKey = 'nickname' | 'rate' | 'answers' | 'games' | 'elo';
export interface Sort<K extends string> {
  key: K;
  descending: boolean;
}
export type PlayerSort = Sort<PlayerSortKey>;

export type CategoryStats = ApiOutput<'GET', '/admin/stats/overview'>['categories'][number];
export type CategorySortKey = 'name' | 'questions' | 'rate' | 'answers' | 'perQuestion' | 'picked';
export type CategorySort = Sort<CategorySortKey>;

/** Klick auf eine Spalte: dieselbe kehrt die Richtung um, eine neue beginnt bei Zahlen oben, bei Namen bei A. */
export const nextSort = <K extends string>(current: Sort<K> | null, key: K): Sort<K> => ({
  key,
  descending: current?.key === key ? !current.descending : key !== 'nickname' && key !== 'name',
});

/** Sortierte Kopie; bei Gleichstand entscheidet die `id`, damit die Reihenfolge feststeht. */
export function sortPlayers<T extends Pick<TopPlayer, PlayerSortKey | 'id'>>(players: readonly T[], sort: PlayerSort): T[] {
  const { key, descending } = sort;
  const compare = (a: T, b: T) => (key === 'nickname' ? a.nickname.localeCompare(b.nickname) : a[key] - b[key]);
  return [...players].sort((a, b) => (descending ? -compare(a, b) : compare(a, b)) || a.id.localeCompare(b.id));
}

/**
 * Sortierte Kopie der Kategorien; ohne Wahl bleibt die Reihenfolge des Servers, und sie entscheidet auch bei
 * Gleichstand. „Gewählt“ zählt nach Anteil, nicht nach Anzahl. Ohne Wert (nie gespielt bzw. nie angeboten)
 * steht eine Kategorie in beiden Richtungen unten. `name` ist der angezeigte, übersetzte Name.
 */
export function sortCategories<T extends Pick<CategoryStats, 'id' | 'name' | 'questions' | 'rate' | 'answers' | 'offered' | 'chosen'>>(
  categories: readonly T[],
  sort: CategorySort | null,
  name: (c: T) => string,
): T[] {
  if (!sort) return [...categories];
  const { key, descending } = sort;
  const sign = descending ? -1 : 1;
  if (key === 'name') return [...categories].sort((a, b) => sign * name(a).localeCompare(name(b)));
  const value = (c: T) => {
    if (key === 'picked') return c.offered ? c.chosen / c.offered : null;
    return key === 'perQuestion' ? perQuestion(c) : c[key];
  };
  return [...categories].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return sign * (x - y);
  });
}

/** Wie viele Kategorien als beste und als schwächste hervorgehoben werden. */
export const HIGHLIGHT_COUNT = 3;

/**
 * Welche Kategorien einer nach Trefferquote sortierten Liste als Top bzw. Flop gelten: die ersten und die
 * letzten drei, höchstens je die Hälfte der Liste, damit keine Kategorie beides ist.
 */
export function highlights<T>(sorted: T[]): { top: T[]; flop: T[] } {
  const n = Math.min(HIGHLIGHT_COUNT, Math.floor(sorted.length / 2));
  return { top: sorted.slice(0, n), flop: n ? sorted.slice(-n) : [] };
}
