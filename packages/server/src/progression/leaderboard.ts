import { DEFAULT_TIME_ZONE, LEADERBOARD_MIN_GAMES, dayKey, weekStart } from '@openquiz/core';
import type { Db } from '../db/types';
import { flameColumns, flameOf } from './streak';

export type LeaderboardKind = 'weekly' | 'elo' | 'authors';

export interface LeaderboardEntry {
  rank: number;
  accountId: string;
  nickname: string;
  avatar: string | null;
  /** Serientage, wenn eine Flamme am Avatar brennt, sonst 0. */
  flame: number;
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
  /** Bis zu fünf Plätze über und unter dem Betrachter (inklusive ihm selbst), sonst leer. */
  around: LeaderboardEntry[];
  /** Anfang des Zeitraums (nur Wochenliste). */
  since: Date | null;
  minGames: number;
}

/** So viele Plätze über und unter dem Betrachter liefert `around`. */
const AROUND = 5;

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
  const since = sinceFor(kind, opts);
  return assemble(kind, since, await loadRanking(db, kind, since, opts.securedOnly ?? false, todayOf(opts)), opts);
}

/**
 * Ranglisten mit kurzem Cache: Die Startseite lädt bei jedem Aufruf Wochen- und Elo-Liste, und die
 * Wochenliste summiert dafür alle XP-Ereignisse der Woche. Die vollständige Reihenfolge jeder Liste wird
 * `ttlMs` lang wiederverwendet; Top-Plätze, eigener Platz und Umgebung entstehen daraus pro Betrachter.
 * Ein eigener Fortschritt erscheint deshalb bis zu `ttlMs` später.
 */
export function createLeaderboards(opts: { db: Db; now?: () => Date; ttlMs?: number; timeZone?: string }) {
  const now = opts.now ?? (() => new Date());
  const ttlMs = opts.ttlMs ?? 30_000;
  const cache = new Map<string, { loadedAt: number; ranking: Promise<RankedRow[]> }>();
  return {
    async get(kind: LeaderboardKind, view: Omit<LeaderboardOptions, 'now' | 'timeZone'> = {}): Promise<Leaderboard> {
      const at = now();
      const full = { ...view, now: at, timeZone: opts.timeZone };
      const since = sinceFor(kind, full);
      const securedOnly = view.securedOnly ?? false;
      const key = `${kind}:${securedOnly}:${since?.getTime() ?? ''}`;
      let hit = cache.get(key);
      if (!hit || at.getTime() - hit.loadedAt >= ttlMs) {
        // Alte Wochen fallen weg; gleichzeitige Anfragen teilen sich eine Abfrage.
        for (const [k, v] of cache) if (at.getTime() - v.loadedAt >= ttlMs) cache.delete(k);
        const ranking = loadRanking(opts.db, kind, since, securedOnly, todayOf(full));
        hit = { loadedAt: at.getTime(), ranking };
        cache.set(key, hit);
        ranking.catch(() => cache.get(key) === hit && cache.delete(key));
      }
      return assemble(kind, since, await hit.ranking, full);
    },
  };
}

export type Leaderboards = ReturnType<typeof createLeaderboards>;

const sinceFor = (kind: LeaderboardKind, opts: LeaderboardOptions): Date | null =>
  kind === 'weekly' ? weekStart(opts.now ?? new Date(), opts.timeZone ?? DEFAULT_TIME_ZONE) : null;

const todayOf = (opts: LeaderboardOptions): string => dayKey(opts.now ?? new Date(), opts.timeZone ?? DEFAULT_TIME_ZONE);

interface RankedRow {
  id: string;
  nickname: string;
  avatar: string | null;
  flame: number;
  isGuest: boolean;
  value: number;
  rank: number;
}

/** Die ganze Liste in Platzierungsreihenfolge (bei Gleichstand: wer zuerst da war, dann `id`). */
async function loadRanking(db: Db, kind: LeaderboardKind, since: Date | null, securedOnly: boolean, today: string): Promise<RankedRow[]> {
  const base: Record<LeaderboardKind, string> = {
    weekly: `SELECT a.id, a.nickname, a.avatar, a.is_guest, a.created_at, ${flameColumns('a')}, SUM(e.amount)::int AS value
               FROM accounts a JOIN xp_events e ON e.account_id = a.id AND e.created_at >= $1
              WHERE a.deleted_at IS NULL AND a.games_played >= $2 AND ($3::boolean = false OR a.is_guest = false)
              GROUP BY a.id HAVING SUM(e.amount) > 0`,
    elo: `SELECT a.id, a.nickname, a.avatar, a.is_guest, a.created_at, ${flameColumns('a')}, a.elo AS value
            FROM accounts a
           WHERE a.deleted_at IS NULL AND a.games_played >= $2 AND ($3::boolean = false OR a.is_guest = false)
             AND $1::timestamptz IS NULL`,
    authors: `SELECT a.id, a.nickname, a.avatar, a.is_guest, a.created_at, ${flameColumns('a')}, a.accepted_contributions AS value
                FROM accounts a
               WHERE a.deleted_at IS NULL AND a.accepted_contributions >= 1 AND a.is_guest = false
                 AND $2::int IS NOT NULL AND $3::boolean IS NOT NULL AND $1::timestamptz IS NULL`,
  };

  const { rows } = await db.query<Record<string, any>>(
    `SELECT id, nickname, avatar, is_guest, streak_days, last_played_on, streak_shields, value,
            rank() OVER (ORDER BY value DESC)::int AS rank
       FROM (${base[kind]}) scores
      ORDER BY value DESC, created_at, id`,
    [since, LEADERBOARD_MIN_GAMES, securedOnly],
  );
  return rows.map((r) => ({ id: r.id, nickname: r.nickname, avatar: r.avatar ?? null, flame: flameOf(r, today), isGuest: r.is_guest, value: r.value, rank: r.rank }));
}

/** Sicht eines Betrachters auf eine Liste: Top-Plätze, sein Platz und bis zu fünf Plätze darüber und darunter. */
function assemble(kind: LeaderboardKind, since: Date | null, ranking: RankedRow[], opts: LeaderboardOptions): Leaderboard {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
  const entry = (r: RankedRow): LeaderboardEntry => ({
    rank: r.rank,
    accountId: r.id,
    nickname: r.nickname,
    avatar: r.avatar,
    flame: r.flame,
    isGuest: r.isGuest,
    value: r.value,
    isMe: r.id === opts.viewerId,
  });
  const entries: LeaderboardEntry[] = [];
  for (const r of ranking) {
    if (r.rank > limit) break;
    entries.push(entry(r));
  }
  const pos = opts.viewerId ? ranking.findIndex((r) => r.id === opts.viewerId) : -1;
  return {
    kind,
    entries,
    me: pos >= 0 ? entry(ranking[pos]!) : null,
    total: ranking.length,
    around: pos >= 0 ? ranking.slice(Math.max(0, pos - AROUND), pos + AROUND + 1).map(entry) : [],
    since,
    minGames: LEADERBOARD_MIN_GAMES,
  };
}
