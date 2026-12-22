import { progressBetween, type GameState } from '@openquiz/core';
import type { Queryable } from '../db/types';

export interface RecordedGame {
  id: string;
  mode: 'friend' | 'random';
  player0_id: string | null;
  player1_id: string | null;
}

/**
 * Schreibt, was ein Zug der Partie hinzugefügt hat, ins Protokoll der Auswertung: jede neue Antwort
 * mit dem Elo des Spielers in diesem Moment und jede neue Kategoriewahl. Läuft in der Transaktion des Zugs.
 */
export async function recordProgress(tx: Queryable, game: RecordedGame, before: GameState, after: GameState, now: Date): Promise<void> {
  const { answers, picks, decided } = progressBetween(before, after);
  for (const p of picks) {
    await tx.query(
      `INSERT INTO category_picks (game_id, round_index, mode, offered, chosen, picked_at)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
      [game.id, p.roundIndex, game.mode, p.offered, p.chosen, now],
    );
  }
  for (const a of answers) {
    const accountId = a.slot === 0 ? game.player0_id : game.player1_id;
    await tx.query(
      `WITH logged AS (
         INSERT INTO answer_log (game_id, round_index, question_index, slot, question_id, version, category_id,
                                 account_id, mode, elo, choice, correct, elapsed_ms, answered_at, duel, estimate, point)
         SELECT $1, $2, $3, $4, q.id, COALESCE($6::int, q.current_version), $7,
                $8::uuid, $9, (SELECT elo FROM accounts WHERE id = $8::uuid), $10, $11, $12, $13, $14, $15, $16
           FROM questions q WHERE q.id = $5
         ON CONFLICT DO NOTHING
         RETURNING question_id, version, correct, duel)
       -- Zähler für das Band der Frage (Balancing), nur wenn die Antwort wirklich neu ist.
       INSERT INTO answer_tallies (question_id, version, answers, correct)
       SELECT question_id, version, 1, correct::int FROM logged WHERE duel IS DISTINCT FROM 'estimate'
       ON CONFLICT (question_id, version) DO UPDATE
          SET answers = answer_tallies.answers + 1, correct = answer_tallies.correct + EXCLUDED.correct`,
      [
        game.id,
        a.roundIndex,
        a.questionIndex,
        a.slot,
        a.question.id,
        a.question.version ?? null,
        a.categoryId,
        accountId,
        game.mode,
        a.answer.choice,
        a.answer.correct,
        a.answer.elapsedMs,
        now,
        a.question.duel ?? null,
        a.answer.estimate ?? null,
        a.point,
      ],
    );
  }
  // Punkte früherer Antworten, die erst jetzt feststehen (vor der Abrechnung, die sie für die Meisterschaft zählt).
  for (const d of decided) {
    await tx.query('UPDATE answer_log SET point = $5 WHERE game_id = $1 AND round_index = $2 AND question_index = $3 AND slot = $4', [
      game.id,
      d.roundIndex,
      d.questionIndex,
      d.slot,
      d.point,
    ]);
  }
}
