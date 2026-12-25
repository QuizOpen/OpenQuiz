import { GAME_CONFIG } from './config';
import type { AnswerRecord } from './game';
import type { PoolQuestion } from './selection';

/** Art einer **Duellfrage**: worin die beiden Antworten verglichen werden (docs/fragetypen.md, „Duellfragen“). */
export type DuelKind = 'zoom' | 'estimate';

/** `true`: Punkt, `false`: keiner, `null`: offen, bis der Gegner geantwortet hat. */
export type Point = boolean | null;

/** Ob die Antwort überhaupt für den Punkt in Frage kommt: beim Zoom nur richtig, beim Schätzen jede abgegebene. */
const contends = (duel: DuelKind, answer: AnswerRecord): boolean =>
  duel === 'estimate' ? answer.estimate != null : answer.correct;

/**
 * Der Punkt für `mine`. `theirs` fehlt, solange der Gegner die Frage nicht beantwortet hat; ist die Partie dann
 * schon zu Ende (`over`, Verfall oder Aufgabe), bekommt ihn, wer geantwortet hat.
 */
export function pointFor(question: PoolQuestion, mine: AnswerRecord, theirs: AnswerRecord | undefined, over: boolean): Point {
  const { duel } = question;
  if (!duel) return mine.correct;
  if (!contends(duel, mine)) return false;
  if (!theirs) return over ? true : null;
  if (!contends(duel, theirs)) return true;
  if (duel === 'zoom') return mine.elapsedMs - theirs.elapsedMs < GAME_CONFIG.zoomTieMs;
  const target = question.target!;
  // Kommazahlen: 8,7 und 8,9 liegen gleich nah an 8,8, rechnerisch aber nicht ganz.
  const slack = 1e-9 * Math.max(1, Math.abs(target));
  return Math.abs(mine.estimate! - target) - Math.abs(theirs.estimate! - target) <= slack;
}

/** Die Zeit, die für eine Zoomfrage zählt: die des Clients, wenn sie zur eigenen Messung passt, sonst diese. */
export function acceptedZoomMs(serverMs: number, clientMs: number | undefined): number {
  if (clientMs === undefined || !Number.isFinite(clientMs)) return serverMs;
  const plausible = clientMs >= 0 && clientMs <= serverMs && clientMs >= serverMs - GAME_CONFIG.zoomClockToleranceMs;
  return plausible ? Math.round(clientMs) : serverMs;
}
