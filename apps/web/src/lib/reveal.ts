/**
 * Die **Auflösung** einer beantworteten Frage (docs/fragetypen.md): Zeichen, Sätze und Zeiten, gleich nach der Antwort
 * (`revealOutcome`) und im Rückblick (`revealReview`). Beide Formen des Servers kommen hier herein, ihre Kodierungen
 * kennt sonst niemand. Sätze sind Textschlüssel; welche davon stehen, entscheidet die Ansicht.
 */
import type { AnswerOutcome, ApiOutput } from './api';
import type { Key } from './i18n.svelte';
import { sameOrder } from './order';
import type { Feedback } from './turn';

type DuelOutcome = NonNullable<AnswerOutcome['duel']>;
type ReviewedQuestion = ApiOutput<'GET', '/games/:id/rounds/:round/review'>['questions'][number];

/** Was eine Antwort in der Rundenübersicht zeigt; `pending`: der Punkt ist offen, bis der Gegner gespielt hat. */
export type Mark = 'unplayed' | 'point' | 'miss' | 'pending';

export interface Reveal {
  mark: Mark;
  /** `null` bei einer Schätzfrage mit Tipp: Sie ist weder richtig noch falsch. */
  verdict: Key | null;
  /** Ob die eigene Zeit ohne Antwort ablief. */
  timedOut: boolean;
  /** Wer den Punkt einer Duellfrage hat, oder solange er offen ist eine Frage danach. Braucht den Namen des Gegners. */
  pointLine: Key | null;
  /** Was der Gegner gemacht hat, soweit es nicht an den Antworten oder am Regler steht. Braucht seinen Namen. */
  opponentLine: Key | null;
  /** Antwortzeiten in Millisekunden, nur bei Zoomfragen. */
  times: { mine: number | null; theirs: number | null };
  /**
   * Nur bei Zoomfragen: Urteil und Punkt in einem Satz. Die laufende Frage zeigt ihn am Bild, weil unter den vier
   * Antworten auf dem Handy kein Platz mehr ist.
   */
  oneSentence: Key[] | null;
}

/** Ein älterer selbst betriebener Server liefert noch keine Punkte; dort zählt, ob die Antwort richtig war. */
export function markOf(answer: { correct: boolean; point?: boolean | null } | undefined): Mark {
  if (!answer) return 'unplayed';
  if (answer.point === null) return 'pending';
  return (answer.point ?? answer.correct) ? 'point' : 'miss';
}

/** Antwortzeit einer Zoomfrage. */
export function seconds(ms: number, lang: string): string {
  return `${(ms / 1000).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}

/** `over`: Die Partie ist zu Ende; was der Gegner nicht gespielt hat, spielt er nicht mehr. */
function pointKey(duel: DuelOutcome, over: boolean): Key | null {
  const { mine, theirs } = duel;
  if (theirs) {
    if (mine.point === true) return theirs.point === true ? 'game.pointBoth' : 'game.pointMe';
    return theirs.point === true ? 'game.pointOpponent' : 'game.pointNone';
  }
  if (mine.point === null) return duel.kind === 'estimate' ? 'estimate.pending' : 'zoom.pending';
  if (mine.point) return 'game.pointMe';
  // Solange die Partie läuft, kann der Gegner den Punkt noch holen.
  return over ? 'game.pointNone' : null;
}

interface Answered {
  correct: boolean;
  timedOut: boolean;
  duel: DuelOutcome | null | undefined;
  /** `null`, solange der Gegner die Frage nicht gespielt hat. `right` gibt es nur bei Reihenfolge-Fragen. */
  opponent: { timedOut: boolean; right: boolean | null } | null;
  over: boolean;
}

function reveal({ correct, timedOut, duel, opponent, over }: Answered): Reveal {
  const estimate = duel?.kind === 'estimate';
  const verdict: Key | null = timedOut ? 'game.timeUp' : estimate ? null : correct ? 'game.correct' : 'game.wrong';
  const pointLine = duel ? pointKey(duel, over) : null;
  let opponentLine: Key | null = null;
  // Ohne Tipp beim Schätzen steht „kein Tipp“ schon am Regler.
  if (opponent && !estimate) {
    if (opponent.timedOut) opponentLine = 'game.opponentTimedOut';
    else if (opponent.right !== null) opponentLine = opponent.right ? 'order.opponentRight' : 'order.opponentWrong';
  }
  const zoom = duel?.kind === 'zoom' ? duel : null;
  const slower = correct && pointLine === 'game.pointOpponent';
  return {
    mark: markOf({ correct, point: duel?.mine.point }),
    verdict,
    timedOut,
    pointLine,
    opponentLine,
    times: { mine: zoom?.mine.elapsedMs ?? null, theirs: zoom?.theirs?.elapsedMs ?? null },
    oneSentence: zoom ? (slower ? ['zoom.slower'] : [verdict, pointLine].filter((key) => key !== null)) : null,
  };
}

/** Die Auflösung gleich nach der eigenen Antwort. Bei Reihenfolge-Fragen ist seine Wahl eine Folge von Positionen. */
export function revealOutcome(feedback: Pick<Feedback, 'correct' | 'timedOut' | 'opponent' | 'solution' | 'duel'>): Reveal {
  const { correct, timedOut, duel, opponent, solution } = feedback;
  const theirs = opponent && {
    timedOut: opponent.choice === null,
    right: solution && Array.isArray(opponent.choice) ? sameOrder(opponent.choice, solution.order) : null,
  };
  // Während man selbst antwortet, läuft die Partie.
  return reveal({ correct, timedOut, duel, opponent: theirs, over: false });
}

/** Die Auflösung im Rückblick. Bei Reihenfolge-Fragen ist `choice` die Nummer der Folge, 0 die richtige. */
export function revealReview(
  question: Pick<ReviewedQuestion, 'correct' | 'myChoice' | 'opponentAnswer' | 'duel' | 'ordering'>,
  over: boolean,
): Reveal {
  const { correct, myChoice, opponentAnswer, duel, ordering } = question;
  const theirs = opponentAnswer && {
    timedOut: opponentAnswer.choice === null,
    right: ordering ? opponentAnswer.choice === 0 : null,
  };
  return reveal({ correct, timedOut: myChoice === null, duel, opponent: theirs, over });
}
