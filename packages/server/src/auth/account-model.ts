import type { Queryable } from '../db/types';

export interface Account {
  id: string;
  nickname: string;
  avatar: string | null;
  email: string | null;
  isGuest: boolean;
  isAdmin: boolean;
  elo: number;
  xp: number;
  /** Bis zu diesem Level wurde die Medaille schon gezeigt. */
  levelSeen: number;
  gamesPlayed: number;
  acceptedContributions: number;
  rejectedContributions: number;
  streakDays: number;
  lastPlayedOn: string | null;
  streakShields: number;
  longestStreak: number;
  /** Jüngere Tage, die ein Schutztag überbrückt hat. */
  streakBridged: string[];
  /** Am Abend warnen, wenn die Serie zu reißen droht. */
  streakWarning: boolean;
  /** Fragetypen, die seine zuletzt benutzte Oberfläche darstellen kann. */
  questionTypes: string[];
  createdAt: Date;
  lastSeenAt: Date;
}

export const ACCOUNT_COLUMNS = `id, nickname, avatar, email::text AS email, is_guest, is_admin, elo, xp, level_seen,
  games_played, accepted_contributions, rejected_contributions, streak_days, last_played_on::text AS last_played_on, streak_shields, longest_streak, streak_bridged::text[] AS streak_bridged, streak_warning,
  question_types, created_at, last_seen_at`;

export function mapAccount(row: Record<string, any>): Account {
  return {
    id: row.id,
    nickname: row.nickname,
    avatar: row.avatar ?? null,
    email: row.email ?? null,
    isGuest: row.is_guest,
    isAdmin: row.is_admin,
    elo: row.elo,
    xp: row.xp,
    levelSeen: row.level_seen,
    gamesPlayed: row.games_played,
    acceptedContributions: row.accepted_contributions,
    rejectedContributions: row.rejected_contributions,
    streakDays: row.streak_days,
    lastPlayedOn: row.last_played_on ?? null,
    streakShields: row.streak_shields,
    longestStreak: row.longest_streak,
    streakBridged: row.streak_bridged,
    streakWarning: row.streak_warning,
    questionTypes: row.question_types,
    createdAt: new Date(row.created_at),
    lastSeenAt: new Date(row.last_seen_at),
  };
}

export async function getAccount(db: Queryable, id: string): Promise<Account | null> {
  const { rows } = await db.query(
    `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = $1 AND deleted_at IS NULL`,
    [id],
  );
  return rows[0] ? mapAccount(rows[0]) : null;
}

