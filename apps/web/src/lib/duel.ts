/** Anzeige der **Duellfragen** (docs/fragetypen.md): der Punkt je Antwort und wer ihn bekommen hat. */
import type { AnswerOutcome } from './api';

type DuelOutcome = NonNullable<AnswerOutcome['duel']>;

/** Was eine Antwort in der Rundenübersicht zeigt; `pending`: der Punkt ist offen, bis der Gegner gespielt hat. */
export type Mark = 'unplayed' | 'point' | 'miss' | 'pending';

/** Ein älterer selbst betriebener Server liefert noch keine Punkte; dort zählt, ob die Antwort richtig war. */
export function markOf(answer: { correct: boolean; point?: boolean | null } | undefined): Mark {
  if (!answer) return 'unplayed';
  if (answer.point === null) return 'pending';
  return (answer.point ?? answer.correct) ? 'point' : 'miss';
}

export type PointWinner = 'me' | 'opponent' | 'both' | 'none';

/** Wer den Punkt hat; `null`, solange der Gegner nicht gespielt hat oder die Frage keinen Vergleich hat. */
export function pointWinner(duel: DuelOutcome | null | undefined): PointWinner | null {
  if (!duel?.theirs) return null;
  const mine = duel.mine.point === true;
  const theirs = duel.theirs.point === true;
  if (mine && theirs) return 'both';
  if (mine) return 'me';
  return theirs ? 'opponent' : 'none';
}

/** Antwortzeit einer Zoomfrage. */
export function seconds(ms: number, lang: string): string {
  return `${(ms / 1000).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}
