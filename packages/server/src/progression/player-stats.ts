import type { Db } from '../db/types';

/** Ausgang beendeter Partien aus Sicht eines Spielers. */
export interface Tally {
  played: number;
  won: number;
  lost: number;
  drawn: number;
}

/** Die Bilanz gegen einen Gegner. */
export interface OpponentTally extends Tally {
  accountId: string;
  nickname: string;
  avatar: string | null;
  isGuest: boolean;
}

export interface PlayerStats extends Tally {
  /** Gegner, gegen die der Spieler am häufigsten gewonnen hat (mindestens ein Sieg). */
  mostWonAgainst: OpponentTally[];
  /** Gegner, gegen die der Spieler am häufigsten verloren hat (mindestens eine Niederlage). */
  mostLostAgainst: OpponentTally[];
}

/** Wie viele Gegner jede der beiden Listen höchstens nennt. */
export const OPPONENT_LIST_LIMIT = 5;

/**
 * Bilanz eines Spielers über alle beendeten Partien, auch aufgegebene und verfallene.
 * Partien gegen gelöschte Gegner zählen in der Summe, erscheinen aber in keiner Gegnerliste.
 */
export async function getPlayerStats(db: Db, accountId: string): Promise<PlayerStats> {
  const { rows } = await db.query<{
    opponent_id: string | null;
    nickname: string | null;
    avatar: string | null;
    is_guest: boolean | null;
    won: number;
    lost: number;
    drawn: number;
  }>(
    `WITH mine AS (
       SELECT CASE WHEN player0_id = $1 THEN player1_id ELSE player0_id END AS opponent_id,
              CASE WHEN winner = 'draw' THEN 'drawn'
                   WHEN winner = CASE WHEN player0_id = $1 THEN '0' ELSE '1' END THEN 'won'
                   ELSE 'lost' END AS result
         FROM games
        WHERE (player0_id = $1 OR player1_id = $1)
          AND status IN ('finished', 'forfeited') AND winner IS NOT NULL)
     SELECT a.id AS opponent_id, a.nickname, a.avatar, a.is_guest,
            count(*) FILTER (WHERE m.result = 'won')::int AS won,
            count(*) FILTER (WHERE m.result = 'lost')::int AS lost,
            count(*) FILTER (WHERE m.result = 'drawn')::int AS drawn
       FROM mine m LEFT JOIN accounts a ON a.id = m.opponent_id AND a.deleted_at IS NULL
      GROUP BY a.id, a.nickname, a.avatar, a.is_guest`,
    [accountId],
  );

  const total: Tally = { played: 0, won: 0, lost: 0, drawn: 0 };
  const opponents: OpponentTally[] = [];
  for (const r of rows) {
    const played = r.won + r.lost + r.drawn;
    total.played += played;
    total.won += r.won;
    total.lost += r.lost;
    total.drawn += r.drawn;
    if (r.opponent_id && r.nickname !== null) {
      opponents.push({
        accountId: r.opponent_id,
        nickname: r.nickname,
        avatar: r.avatar ?? null,
        isGuest: r.is_guest ?? false,
        played,
        won: r.won,
        lost: r.lost,
        drawn: r.drawn,
      });
    }
  }
  return { ...total, ...rankOpponents(opponents) };
}

/**
 * Die beiden Gegnerlisten: nach Siegen bzw. Niederlagen absteigend; bei Gleichstand zuerst
 * der Gegner mit der deutlicheren Bilanz, dann der mit mehr Partien, zuletzt nach Konto-ID.
 */
export function rankOpponents(opponents: OpponentTally[]): Pick<PlayerStats, 'mostWonAgainst' | 'mostLostAgainst'> {
  const by = (main: 'won' | 'lost', other: 'won' | 'lost') => (a: OpponentTally, b: OpponentTally) =>
    b[main] - a[main] || a[other] - b[other] || b.played - a.played || (a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : 0);
  return {
    mostWonAgainst: opponents.filter((o) => o.won > 0).sort(by('won', 'lost')).slice(0, OPPONENT_LIST_LIMIT),
    mostLostAgainst: opponents.filter((o) => o.lost > 0).sort(by('lost', 'won')).slice(0, OPPONENT_LIST_LIMIT),
  };
}
