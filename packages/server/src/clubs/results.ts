import { CLUB, leaguePoints, weekStart, type Slot } from '@openquiz/core';
import type { Queryable } from '../db/types';
import type { ClubResult } from './types';

/**
 * Hält eine beendete Partie in jedem Club fest, in dem beide Spieler jetzt Mitglied sind (ADR 0004). Über der
 * Wochengrenze steht die Zeile ohne Punkte, damit das Ergebnis sagen kann, warum es nichts gab.
 * Die Abrechnung hat beide Konten gesperrt, so zählen zwei gleichzeitig endende Partien nicht beide als dritte.
 */
export async function recordClubResults(
  tx: Queryable,
  gameId: string,
  players: [string, string],
  winner: Slot | 'draw',
  now: Date,
  timeZone: string,
): Promise<void> {
  const clubs = await tx.query<{ club_id: string }>(
    `SELECT club_id FROM club_members WHERE account_id IN ($1, $2) GROUP BY club_id HAVING count(*) = 2 ORDER BY club_id`,
    players,
  );
  const since = weekStart(now, timeZone);
  for (const { club_id: clubId } of clubs.rows) {
    const counted = await tx.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM club_results
        WHERE club_id = $1 AND account_id = $2 AND opponent_id = $3 AND points IS NOT NULL AND finished_at >= $4`,
      [clubId, players[0], players[1], since],
    );
    const counts = counted.rows[0]!.n < CLUB.countedPerPairPerWeek;
    for (const slot of [0, 1] as const) {
      await tx.query(
        `INSERT INTO club_results (club_id, game_id, account_id, opponent_id, points, finished_at) VALUES ($1, $2, $3, $4, $5, $6)`,
        [clubId, gameId, players[slot], players[slot === 0 ? 1 : 0], counts ? leaguePoints(winner, slot) : null, now],
      );
    }
  }
}

/** Was die Partie dem Spieler in seinen Clubs gebracht hat, in der Reihenfolge seiner Beitritte. */
export async function getClubResults(db: Queryable, gameId: string, accountId: string): Promise<ClubResult[]> {
  const { rows } = await db.query<{ club_id: string; name: string; points: number | null }>(
    `SELECT c.id AS club_id, c.name, r.points
       FROM club_results r
       JOIN clubs c ON c.id = r.club_id
       JOIN club_members m ON m.club_id = r.club_id AND m.account_id = r.account_id
      WHERE r.game_id = $1 AND r.account_id = $2
      ORDER BY m.joined_at, c.id`,
    [gameId, accountId],
  );
  return rows.map((r) => ({ clubId: r.club_id, name: r.name, points: r.points }));
}
