import type { Queryable } from '../db/types';
import { NEWS_CATEGORY_ID, NEWS_MIN_FRESH_QUESTIONS } from './news';

/**
 * Wann eine Kategorie spielbar ist: Sie hat in der Sprache genug freigegebene, nicht abgelaufene Fragen. Die
 * Kategorie „Aktuelles“ braucht deutlich mehr (`NEWS_MIN_FRESH_QUESTIONS`) als die anderen (`min`), sonst
 * wiederholte sie sich zu schnell. Partiestart und Sperre durch Meldungen fragen beide hier, damit sie sich
 * nicht widersprechen.
 */
export function minQuestionsFor(categoryId: string, min: number): number {
  return categoryId === NEWS_CATEGORY_ID ? NEWS_MIN_FRESH_QUESTIONS : min;
}

/** Kategorien der Sprache, die jetzt spielbar sind, nach Kennung sortiert. */
export async function playableCategoryIds(tx: Queryable, language: string, min: number, now: Date): Promise<string[]> {
  const { rows } = await tx.query<{ category_id: string }>(
    `SELECT category_id FROM questions
      WHERE status = 'approved' AND language = $1 AND (expires_at IS NULL OR expires_at > $2)
      GROUP BY category_id HAVING count(*) >= CASE WHEN category_id = $3 THEN $4::int ELSE $5::int END
      ORDER BY category_id`,
    [language, now, NEWS_CATEGORY_ID, NEWS_MIN_FRESH_QUESTIONS, min],
  );
  return rows.map((r) => r.category_id);
}

/**
 * Ob die Kategorie spielbar bleibt, wenn eine ihrer Fragen wegfällt: Sie ist es jetzt, und danach blieben noch
 * genug. Ist sie schon nicht mehr spielbar, kostet eine weitere Sperre nichts mehr.
 */
export async function staysPlayableWithout(tx: Queryable, categoryId: string, language: string, min: number, now: Date): Promise<boolean> {
  const { rows } = await tx.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM questions
      WHERE status = 'approved' AND category_id = $1 AND language = $2 AND (expires_at IS NULL OR expires_at > $3)`,
    [categoryId, language, now],
  );
  return rows[0]!.n !== minQuestionsFor(categoryId, min);
}
