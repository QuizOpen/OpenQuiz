import type { ApiOutput } from './api';

/** Statistik einer Frage, wie die API sie liefert (aktuelle Fassung und alle Fassungen). */
export type QuestionStats = NonNullable<ApiOutput<'GET', '/admin/questions'>['questions'][number]['stats']>;

/** Anteil als ganze Prozent, z. B. „67 %“; ohne Wert „–“. */
export const pct = (x: number | null | undefined): string => (x === null || x === undefined ? '–' : `${Math.round(x * 100)} %`);

/** Trennschärfe in Prozentpunkten mit Vorzeichen, z. B. „+12“. */
export const points = (d: number): string => {
  const n = Math.round(d * 100);
  return n > 0 ? `+${n}` : String(n);
};

export type TopPlayer = ApiOutput<'GET', '/admin/stats/overview'>['topPlayers'][number];
export type PlayerSortKey = 'nickname' | 'rate' | 'answers' | 'games' | 'elo';
export interface PlayerSort {
  key: PlayerSortKey;
  descending: boolean;
}

/** Klick auf eine Spalte: dieselbe kehrt die Richtung um, eine neue beginnt bei Zahlen oben, bei Namen bei A. */
export const nextSort = (current: PlayerSort, key: PlayerSortKey): PlayerSort => ({
  key,
  descending: current.key === key ? !current.descending : key !== 'nickname',
});

/** Sortierte Kopie; bei Gleichstand entscheidet die `id`, damit die Reihenfolge feststeht. */
export function sortPlayers<T extends Pick<TopPlayer, PlayerSortKey | 'id'>>(players: readonly T[], sort: PlayerSort): T[] {
  const { key, descending } = sort;
  const compare = (a: T, b: T) => (key === 'nickname' ? a.nickname.localeCompare(b.nickname) : a[key] - b[key]);
  return [...players].sort((a, b) => (descending ? -compare(a, b) : compare(a, b)) || a.id.localeCompare(b.id));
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
