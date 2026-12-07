import { DEFAULT_TIME_ZONE, LEADERBOARD_MIN_GAMES, weekStart } from '@openquiz/core';
import type { Db } from '../db/types';

export type LeaderboardKind = 'weekly' | 'elo' | 'authors';

export interface LeaderboardEntry {
  rank: number;
  accountId: string;
  nickname: string;
  avatar: string | null;
  isGuest: boolean;
  value: number;
  isMe: boolean;
}

export interface Leaderboard {
  kind: LeaderboardKind;
  entries: LeaderboardEntry[];
  /** Platz des Betrachters, auch wenn er nicht unter den Top-Einträgen ist. */
  me: LeaderboardEntry | null;
  /** Anzahl aller Plätze in dieser Liste. */
  total: number;
  /** Bis zu zwei Plätze über und unter dem Betrachter (inklusive ihm selbst), sonst leer. */
  around: LeaderboardEntry[];
  /** Anfang des Zeitraums (nur Wochenliste). */
  since: Date | null;
  minGames: number;
}

export interface LeaderboardOptions {
  viewerId?: string | null;
  /** Nur gesicherte Konten (Gäste ausblenden). */
  securedOnly?: boolean;
  limit?: number;
  now?: Date;
  timeZone?: string;
}

/**
 * Ranglisten: Wochen-XP (montags um 0 Uhr zurückgesetzt), Elo und beste Autoren.
 * Spieler erscheinen erst nach `LEADERBOARD_MIN_GAMES` Partien, damit frische Wegwerf-Konten
 * die Listen nicht fluten; die Autoren-Liste braucht mindestens einen angenommenen Beitrag.
 */
export async function getLeaderboard(
  db: Db,
  kind: LeaderboardKind,
  opts: LeaderboardOptions = {},
): Promise<Leaderboard> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
  const since = kind === 'weekly' ? weekStart(opts.now ?? new Date(), opts.timeZone ?? DEFAULT_TIME_ZONE) : null;

  const base: Record<LeaderboardKind, string> = {
    weekly: `SELECT a.id, a.nickname, a.avatar, a.is_guest, a.created_at, SUM(e.amount)::int AS value
               FROM accounts a JOIN xp_events e ON e.account_id = a.id AND e.created_at >= $1
              WHERE a.deleted_at IS NULL AND a.games_played >= $2 AND ($3::boolean = false OR a.is_guest = false)
              GROUP BY a.id HAVING SUM(e.amount) > 0`,
    elo: `SELECT a.id, a.nickname, a.avatar, a.is_guest, a.created_at, a.elo AS value
            FROM accounts a
           WHERE a.deleted_at IS NULL AND a.games_played >= $2 AND ($3::boolean = false OR a.is_guest = false)
             AND $1::timestamptz IS NULL`,
    authors: `SELECT a.id, a.nickname, a.avatar, a.is_guest, a.created_at, a.accepted_contributions AS value
                FROM accounts a
               WHERE a.deleted_at IS NULL AND a.accepted_contributions >= 1 AND a.is_guest = false
                 AND $2::int IS NOT NULL AND $3::boolean IS NOT NULL AND $1::timestamptz IS NULL`,
  };

  const { rows } = await db.query<Record<string, any>>(
    `WITH scores AS (${base[kind]}),
          ranked AS (
            SELECT scores.*, rank() OVER (ORDER BY value DESC)::int AS rank,
                   row_number() OVER (ORDER BY value DESC, created_at, id)::int AS pos,
                   count(*) OVER ()::int AS total
              FROM scores),
          me AS (SELECT pos FROM ranked WHERE id = $5::uuid)
     SELECT ranked.*, (ranked.pos BETWEEN me.pos - 2 AND me.pos + 2) AS near
       FROM ranked LEFT JOIN me ON true
      WHERE ranked.rank <= $4 OR ranked.pos BETWEEN me.pos - 2 AND me.pos + 2
      ORDER BY ranked.pos`,
    [since, LEADERBOARD_MIN_GAMES, opts.securedOnly ?? false, limit, opts.viewerId ?? null],
  );

  const map = (r: Record<string, any>): LeaderboardEntry => ({
    rank: r.rank,
    accountId: r.id,
    nickname: r.nickname,
    avatar: r.avatar ?? null,
    isGuest: r.is_guest,
    value: r.value,
    isMe: r.id === opts.viewerId,
  });
  const all = rows.map(map);
  const me = all.find((e) => e.isMe) ?? null;
  return {
    kind,
    entries: all.filter((e) => e.rank <= limit),
    me,
    total: rows[0]?.total ?? (await countRanked(db, base[kind], since, opts.securedOnly ?? false)),
    around: me ? rows.filter((r) => r.near).map(map) : [],
    since,
    minGames: LEADERBOARD_MIN_GAMES,
  };
}

async function countRanked(db: Db, base: string, since: Date | null, securedOnly: boolean): Promise<number> {
  const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM (${base}) s`, [since, LEADERBOARD_MIN_GAMES, securedOnly]);
  return rows[0]?.n ?? 0;
}
