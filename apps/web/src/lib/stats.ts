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
