import type { Point } from './duel';
import { answerPoint, type AnswerRecord, type GameState, type Slot } from './game';
import type { PoolQuestion } from './selection';

/** Eine Antwort, die ein Zug der Partie hinzugefügt hat, mit der Frage in der gespielten Fassung. */
export interface GivenAnswer {
  roundIndex: number;
  questionIndex: number;
  slot: Slot;
  categoryId: string;
  question: PoolQuestion;
  answer: AnswerRecord;
  /** Nur bei Duellfragen: der Punkt nach diesem Zug, `null` solange er offen ist. */
  point: Point;
}

/** Ein bis dahin offener Punkt, den ein Zug entschieden hat (zweite Antwort, Verfall oder Aufgabe). */
export interface DecidedPoint {
  roundIndex: number;
  questionIndex: number;
  slot: Slot;
  point: boolean;
}

/** Eine Kategoriewahl, die ein Zug der Partie hinzugefügt hat. */
export interface CategoryPick {
  roundIndex: number;
  offered: string[];
  chosen: string;
}

/**
 * Was zwischen zwei Ständen derselben Partie neu hinzukam: gegebene Antworten, gewählte Kategorien und
 * entschiedene Punkte.
 * Der Server schreibt daraus das Protokoll für die Auswertung, egal welcher Zug den Stand verändert hat.
 */
export function progressBetween(
  before: GameState,
  after: GameState,
): { answers: GivenAnswer[]; picks: CategoryPick[]; decided: DecidedPoint[] } {
  const answers: GivenAnswer[] = [];
  const picks: CategoryPick[] = [];
  const decided: DecidedPoint[] = [];
  after.rounds.forEach((round, roundIndex) => {
    const old = before.rounds[roundIndex];
    if (round.categoryId === null) return;
    if (!old || old.categoryId === null) {
      picks.push({ roundIndex, offered: [...round.categoryChoices], chosen: round.categoryId });
    }
    for (const slot of [0, 1] as const) {
      const known = old?.answers[slot].length ?? 0;
      for (let questionIndex = 0; questionIndex < known; questionIndex++) {
        if (!round.questions[questionIndex]!.duel || answerPoint(before, roundIndex, questionIndex, slot) !== null) continue;
        const point = answerPoint(after, roundIndex, questionIndex, slot);
        if (point !== null) decided.push({ roundIndex, questionIndex, slot, point });
      }
      round.answers[slot].slice(known).forEach((answer, i) => {
        const questionIndex = known + i;
        answers.push({
          roundIndex,
          questionIndex,
          slot,
          categoryId: round.categoryId!,
          question: round.questions[questionIndex]!,
          answer,
          point: round.questions[questionIndex]!.duel ? answerPoint(after, roundIndex, questionIndex, slot) : null,
        });
      });
    }
  });
  return { answers, picks, decided };
}
