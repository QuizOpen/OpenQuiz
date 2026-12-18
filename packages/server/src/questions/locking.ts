import { releaseLock } from '@openquiz/core';
import type { Queryable } from '../db/types';
import { staysPlayableWithout } from './playable';

/**
 * Sperren einer Frage durch Meldungen und Aufheben der Sperre. Gesperrt wird nur, wenn die Kategorie danach
 * spielbar bleibt (`playable.ts`); sonst könnten Meldungen dafür sorgen, dass keine Partie mehr startet oder die
 * Kategorie nicht mehr angeboten wird. Die Meldungen bleiben zur Prüfung liegen. Ein Admin, der den Status
 * direkt setzt, geht an dieser Prüfung vorbei: Er sieht die Frage und entscheidet selbst.
 */
export async function lockIfCategoryStaysPlayable(
  tx: Queryable,
  question: { id: string; categoryId: string; language: string },
  min: number,
  now: Date,
): Promise<boolean> {
  // Gleichzeitige Sperren in derselben Kategorie zählen nacheinander.
  await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`lock:${question.categoryId}:${question.language}`]);
  if (!(await staysPlayableWithout(tx, question.categoryId, question.language, min, now))) return false;
  await tx.query("UPDATE questions SET status = 'locked' WHERE id = $1 AND status = 'approved'", [question.id]);
  return true;
}

/** Hebt die Sperre einer Frage auf: Sie spielt wieder mit, ihre Meldungen sind erledigt, die Schutzfrist beginnt. */
export async function liftLock(tx: Queryable, questionId: string, now: Date): Promise<void> {
  const release = releaseLock(now.getTime());
  await tx.query('UPDATE questions SET status = $2, protected_until = $3, reports_reset_at = $4 WHERE id = $1', [
    questionId,
    release.status,
    new Date(release.protectedUntil),
    new Date(release.reportsResetAt),
  ]);
}
