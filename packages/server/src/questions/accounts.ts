import type { AccountTransfer } from '../db/types';

/** Gesehene Fragen, Meldungen, Fragen und Beiträge samt Annahmequote gehen auf ein anderes Konto über. */
export const questionAccountTransfer: AccountTransfer = {
  columns: [
    'seen_questions.account_id',
    'question_reports.reporter_id',
    'questions.created_by',
    'question_versions.authored_by',
    'contributions.author_id',
    'contributions.reviewer_id',
  ],
  async transfer(tx, fromId, toId) {
    await tx.query(
      `INSERT INTO seen_questions (account_id, question_id, seen_at)
       SELECT $2, question_id, seen_at FROM seen_questions WHERE account_id = $1
       ON CONFLICT DO NOTHING`,
      [fromId, toId],
    );
    // Pro Spieler und Frage zählt eine Meldung; hat das Ziel schon gemeldet, bleibt seine.
    await tx.query(
      `INSERT INTO question_reports (question_id, reporter_id, reason, created_at, comment)
       SELECT question_id, $2, reason, created_at, comment FROM question_reports WHERE reporter_id = $1
       ON CONFLICT DO NOTHING`,
      [fromId, toId],
    );
    await tx.query('UPDATE questions SET created_by = $2 WHERE created_by = $1', [fromId, toId]);
    await tx.query('UPDATE question_versions SET authored_by = $2 WHERE authored_by = $1', [fromId, toId]);
    // Vier-Augen-Prinzip: Ein Beitrag, über den das Ziel entschieden hat, bekommt es nicht als Autor (und umgekehrt).
    await tx.query('UPDATE contributions SET author_id = $2 WHERE author_id = $1 AND reviewer_id IS DISTINCT FROM $2', [fromId, toId]);
    await tx.query('UPDATE contributions SET reviewer_id = $2 WHERE reviewer_id = $1 AND author_id <> $2', [fromId, toId]);
    await tx.query(
      `UPDATE accounts t
          SET accepted_contributions = t.accepted_contributions + f.accepted_contributions,
              rejected_contributions = t.rejected_contributions + f.rejected_contributions
         FROM accounts f
        WHERE t.id = $2 AND f.id = $1`,
      [fromId, toId],
    );
  },
};
