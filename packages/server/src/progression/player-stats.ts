import type { Db, Queryable } from '../db/types';
import { flameColumns, flameOf } from './streak';
import { COUNTS_FOR_MASTERY } from './mastery';

/** Ausgang beendeter Partien aus Sicht eines Spielers. */
export interface Tally {
  played: number;
  won: number;
  lost: number;
  drawn: number;
}

/** Siege, Niederlagen und Unentschieden gegen einen Gegner. */
export type HeadToHead = Pick<Tally, 'won' | 'lost' | 'drawn'>;

/** Die Bilanz gegen einen Gegner. */
export interface OpponentTally extends Tally {
  accountId: string;
  nickname: string;
  avatar: string | null;
  /** Serientage, wenn eine Flamme am Avatar brennt, sonst 0. */
  flame: number;
  isGuest: boolean;
}

/** Wie gut ein Spieler in einer Kategorie antwortet. */
export interface CategoryAccuracy {
  categoryId: string;
  name: string;
  answers: number;
  correct: number;
  /** Trefferquote von 0 bis 1. */
  rate: number;
}

/** Wie oft ein Spieler eine Kategorie gewählt hat und wie oft sie ihm zur Wahl stand. */
export interface CategoryChoice {
  categoryId: string;
  name: string;
  picks: number;
  offered: number;
}

export interface PlayerStats extends Tally {
  /** Alle gegebenen Antworten; ein Zeitablauf zählt als falsch. Abgebrochene Partien zählen nicht. */
  answers: number;
  correct: number;
  /** Trefferquote über alle Antworten (0 bis 1); `null` ohne Antwort. */
  accuracy: number | null;
  /** Alle Kategorien mit Antworten, von der höchsten Trefferquote zur niedrigsten. Schätzfragen haben keine. */
  categories: CategoryAccuracy[];
  /** Je Kategorie, was für die Meisterschaft zählt: richtige Antworten und gewonnene Schätzfragen. */
  mastery: { categoryId: string; name: string; count: number }[];
  /** Die Kategorie, die der Spieler am häufigsten wählt; `null`, wenn er noch nie gewählt hat. */
  mostChosen: CategoryChoice | null;
  /** Die Kategorie, die er am seltensten wählt, auch wenn er sie nie gewählt hat; `null`, wenn es keine zweite gibt. */
  leastChosen: CategoryChoice | null;
  /** Gegner, gegen die der Spieler am häufigsten gewonnen hat (mindestens ein Sieg). */
  mostWonAgainst: OpponentTally[];
  /** Gegner, gegen die der Spieler am häufigsten verloren hat (mindestens eine Niederlage). */
  mostLostAgainst: OpponentTally[];
}

/** CTE `mine`: die beendeten Partien des Kontos `$1` mit Gegner und Ausgang aus seiner Sicht. */
const finishedGames = `mine AS (
  SELECT CASE WHEN player0_id = $1 THEN player1_id ELSE player0_id END AS opponent_id,
         CASE WHEN winner = 'draw' THEN 'drawn'
              WHEN winner = CASE WHEN player0_id = $1 THEN '0' ELSE '1' END THEN 'won'
              ELSE 'lost' END AS result
    FROM games
   WHERE (player0_id = $1 OR player1_id = $1)
     AND status IN ('finished', 'forfeited') AND winner IS NOT NULL)`;

/** Wie viele Gegner jede der beiden Listen höchstens nennt. */
export const OPPONENT_LIST_LIMIT = 5;

/**
 * Bilanz eines Spielers über alle beendeten Partien, auch aufgegebene und verfallene.
 * Partien gegen gelöschte Gegner zählen in der Summe, erscheinen aber in keiner Gegnerliste.
 */
export async function getPlayerStats(db: Db, accountId: string, today: string): Promise<PlayerStats> {
  const { rows } = await db.query<{
    opponent_id: string | null;
    nickname: string | null;
    avatar: string | null;
    is_guest: boolean | null;
    won: number;
    lost: number;
    drawn: number;
  }>(
    `WITH ${finishedGames}
     SELECT a.id AS opponent_id, a.nickname, a.avatar, a.is_guest, ${flameColumns('a')},
            count(*) FILTER (WHERE m.result = 'won')::int AS won,
            count(*) FILTER (WHERE m.result = 'lost')::int AS lost,
            count(*) FILTER (WHERE m.result = 'drawn')::int AS drawn
       FROM mine m LEFT JOIN accounts a ON a.id = m.opponent_id AND a.deleted_at IS NULL
      GROUP BY a.id, a.nickname, a.avatar, a.is_guest, a.streak_days, a.last_played_on, a.streak_shields`,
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
        flame: flameOf(r, today),
        isGuest: r.is_guest ?? false,
        played,
        won: r.won,
        lost: r.lost,
        drawn: r.drawn,
      });
    }
  }
  return { ...total, ...(await getCategoryStats(db, accountId)), ...rankOpponents(opponents) };
}

/**
 * Die Bilanz gegen jeden der genannten Gegner aus allen beendeten Partien, gleich in welchem Modus.
 * Gegner ohne eine solche Partie stehen mit lauter Nullen darin.
 */
export async function getHeadToHeads(db: Queryable, accountId: string, opponentIds: string[]): Promise<Map<string, HeadToHead>> {
  const records = new Map<string, HeadToHead>(opponentIds.map((id) => [id, { won: 0, lost: 0, drawn: 0 }]));
  if (!opponentIds.length) return records;
  const { rows } = await db.query<{ opponent_id: string; won: number; lost: number; drawn: number }>(
    `WITH ${finishedGames}
     SELECT opponent_id, count(*) FILTER (WHERE result = 'won')::int AS won,
            count(*) FILTER (WHERE result = 'lost')::int AS lost,
            count(*) FILTER (WHERE result = 'drawn')::int AS drawn
       FROM mine WHERE opponent_id = ANY($2::uuid[])
      GROUP BY opponent_id`,
    [accountId, opponentIds],
  );
  for (const r of rows) records.set(r.opponent_id, { won: r.won, lost: r.lost, drawn: r.drawn });
  return records;
}

/**
 * Trefferquote und Kategoriewahl eines Spielers. Beides zählt auch Antworten und Wahlen in laufenden Partien,
 * aber nie die einer abgebrochenen (abgelehnte Revanche oder Verfall vor der ersten gemeinsamen Runde).
 */
async function getCategoryStats(
  db: Db,
  accountId: string,
): Promise<Pick<PlayerStats, 'answers' | 'correct' | 'accuracy' | 'categories' | 'mastery' | 'mostChosen' | 'leastChosen'>> {
  const answered = await db.query<{ category_id: string; name: string; answers: number; correct: number; mastery: number }>(
    `SELECT a.category_id, COALESCE(c.name, a.category_id) AS name,
            count(*) FILTER (WHERE a.duel IS DISTINCT FROM 'estimate')::int AS answers,
            count(*) FILTER (WHERE a.correct)::int AS correct,
            count(*) FILTER (WHERE ${COUNTS_FOR_MASTERY})::int AS mastery
       FROM answer_log a
       JOIN games g ON g.id = a.game_id
       LEFT JOIN categories c ON c.id = a.category_id
      WHERE a.account_id = $1 AND g.status <> 'cancelled'
      GROUP BY a.category_id, c.name`,
    [accountId],
  );
  // Gewählt hat in Runde i der Spieler, der laut Spielzustand dort `chooser` ist.
  const picked = await db.query<{ category_id: string; name: string; picks: number; offered: number }>(
    `WITH mine AS (
       SELECT p.chosen, p.offered
         FROM category_picks p
         JOIN games g ON g.id = p.game_id
        WHERE g.status <> 'cancelled' AND (g.player0_id = $1 OR g.player1_id = $1)
          AND g.state->'rounds'->(p.round_index::int)->>'chooser' = CASE WHEN g.player0_id = $1 THEN '0' ELSE '1' END),
     offers AS (SELECT o AS category_id, count(*)::int AS offered FROM mine, unnest(mine.offered) AS o GROUP BY o),
     picks AS (SELECT chosen AS category_id, count(*)::int AS picks FROM mine GROUP BY chosen)
     SELECT o.category_id, COALESCE(c.name, o.category_id) AS name, COALESCE(p.picks, 0) AS picks, o.offered
       FROM offers o
       LEFT JOIN picks p ON p.category_id = o.category_id
       LEFT JOIN categories c ON c.id = o.category_id`,
    [accountId],
  );
  const categories = rankCategories(
    answered.rows
      .filter((r) => r.answers > 0)
      .map((r) => ({ categoryId: r.category_id, name: r.name, answers: r.answers, correct: r.correct, rate: r.correct / r.answers })),
  );
  const mastery = answered.rows
    .filter((r) => r.mastery > 0)
    .map((r) => ({ categoryId: r.category_id, name: r.name, count: r.mastery }));
  const answers = categories.reduce((n, c) => n + c.answers, 0);
  const correct = categories.reduce((n, c) => n + c.correct, 0);
  return {
    answers,
    correct,
    accuracy: answers ? correct / answers : null,
    categories,
    mastery,
    ...extremeChoices(picked.rows.map((r) => ({ categoryId: r.category_id, name: r.name, picks: r.picks, offered: r.offered }))),
  };
}

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Von der höchsten Trefferquote zur niedrigsten; bei Gleichstand zuerst die Kategorie mit mehr Antworten, dann nach Name und ID. */
export function rankCategories(categories: CategoryAccuracy[]): CategoryAccuracy[] {
  return [...categories].sort(
    (a, b) => b.rate - a.rate || b.answers - a.answers || compareText(a.name, b.name) || compareText(a.categoryId, b.categoryId),
  );
}

/**
 * Die am häufigsten und die am seltensten gewählte Kategorie. Bei Gleichstand gilt als häufiger, was seltener
 * zur Wahl stand (öfter gewählt, wenn möglich), und als seltener, was öfter zur Wahl stand und trotzdem liegen blieb.
 * Ohne eine einzige Wahl gibt es beides nicht; mit nur einer Kategorie keine „seltenste“.
 */
export function extremeChoices(choices: CategoryChoice[]): Pick<PlayerStats, 'mostChosen' | 'leastChosen'> {
  if (!choices.some((c) => c.picks > 0)) return { mostChosen: null, leastChosen: null };
  const tie = (a: CategoryChoice, b: CategoryChoice) => compareText(a.name, b.name) || compareText(a.categoryId, b.categoryId);
  const most = [...choices].sort((a, b) => b.picks - a.picks || a.offered - b.offered || tie(a, b))[0]!;
  const least = [...choices].filter((c) => c.categoryId !== most.categoryId).sort((a, b) => a.picks - b.picks || b.offered - a.offered || tie(a, b))[0];
  return { mostChosen: most, leastChosen: least ?? null };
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
