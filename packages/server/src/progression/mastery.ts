import { masteryTier, masteryXp } from '@openquiz/core';
import type { Queryable } from '../db/types';
import { awardXp } from './xp';

/** Eine beim Partie-Ende erreichte Meisterschafts-Stufe. */
export interface MasteryAward {
  categoryId: string;
  /** 1 Bronze, 2 Silber, 3 Gold */
  tier: number;
  xp: number;
}

/**
 * Was für die Meisterschaft zählt (SQL über `answer_log a`): eine richtige Antwort, bei einer Schätzfrage der
 * gewonnene Punkt.
 */
export const COUNTS_FOR_MASTERY = `(CASE WHEN a.duel = 'estimate' THEN a.point IS TRUE ELSE a.correct END)`;

/**
 * Vergibt beim Partie-Ende die XP jeder neu erreichten Stufe in den Kategorien dieser Partie. Gezählt wird wie in
 * der Statistik, also auch Antworten aus noch laufenden Partien. Eine vergebene Stufe bleibt vergeben, auch wenn
 * der Stand durch eine später abgebrochene Partie wieder darunter fällt: So bringt sie nie zweimal XP.
 */
export async function awardMastery(tx: Queryable, accountId: string, gameId: string, now: Date): Promise<void> {
  const { rows } = await tx.query<{ category_id: string; correct: number }>(
    `SELECT a.category_id, count(*)::int AS correct
       FROM answer_log a
       JOIN games g ON g.id = a.game_id
      WHERE a.account_id = $1 AND ${COUNTS_FOR_MASTERY} AND g.status <> 'cancelled'
        AND a.category_id IN (SELECT category_id FROM answer_log WHERE game_id = $2 AND account_id = $1)
      GROUP BY a.category_id
      ORDER BY a.category_id`,
    [accountId, gameId],
  );
  for (const { category_id: categoryId, correct } of rows) {
    for (let tier = 1; tier <= masteryTier(correct); tier++) {
      const added = await tx.query(
        `INSERT INTO mastery_awards (account_id, category_id, tier, game_id, awarded_at) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT DO NOTHING RETURNING tier`,
        [accountId, categoryId, tier, gameId, now],
      );
      if (added.rows.length) await awardXp(tx, accountId, masteryXp(tier), 'mastery', now, gameId);
    }
  }
}

/** Was der Spieler mit dieser Partie an Stufen erreicht hat. */
export async function getMasteryAwards(db: Queryable, gameId: string, accountId: string): Promise<MasteryAward[]> {
  const { rows } = await db.query<{ category_id: string; tier: number }>(
    'SELECT category_id, tier FROM mastery_awards WHERE game_id = $1 AND account_id = $2 ORDER BY category_id, tier',
    [gameId, accountId],
  );
  return rows.map((r) => ({ categoryId: r.category_id, tier: r.tier, xp: masteryXp(r.tier) }));
}
