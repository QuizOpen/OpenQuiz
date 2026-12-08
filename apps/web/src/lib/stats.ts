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
