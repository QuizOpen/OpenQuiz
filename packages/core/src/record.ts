import type { AnswerRecord, GameState, Slot } from './game';
import type { PoolQuestion } from './selection';

/** Eine Antwort, die ein Zug der Partie hinzugefügt hat, mit der Frage in der gespielten Fassung. */
export interface GivenAnswer {
  roundIndex: number;
  questionIndex: number;
  slot: Slot;
  categoryId: string;
  question: PoolQuestion;
  answer: AnswerRecord;
}

/** Eine Kategoriewahl, die ein Zug der Partie hinzugefügt hat. */
export interface CategoryPick {
  roundIndex: number;
  offered: string[];
  chosen: string;
}

/**
 * Was zwischen zwei Ständen derselben Partie neu hinzukam: gegebene Antworten und gewählte Kategorien.
 * Der Server schreibt daraus das Protokoll für die Auswertung, egal welcher Zug den Stand verändert hat.
 */
export function progressBetween(before: GameState, after: GameState): { answers: GivenAnswer[]; picks: CategoryPick[] } {
  const answers: GivenAnswer[] = [];
  const picks: CategoryPick[] = [];
  after.rounds.forEach((round, roundIndex) => {
    const old = before.rounds[roundIndex];
    if (round.categoryId === null) return;
    if (!old || old.categoryId === null) {
      picks.push({ roundIndex, offered: [...round.categoryChoices], chosen: round.categoryId });
    }
    for (const slot of [0, 1] as const) {
      const known = old?.answers[slot].length ?? 0;
      round.answers[slot].slice(known).forEach((answer, i) => {
        const questionIndex = known + i;
        answers.push({
          roundIndex,
          questionIndex,
          slot,
          categoryId: round.categoryId!,
          question: round.questions[questionIndex]!,
          answer,
        });
      });
    }
  });
  return { answers, picks };
}
