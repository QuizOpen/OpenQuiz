import { DEFAULT_TIME_ZONE } from '@openquiz/core';
import type { AuthConfig, AuthDeps } from './auth/config';
import type { Mailer } from './auth/mailer';
import type { Db } from './db/types';
import type { GameDeps, GamesConfig, Notifier } from './games/types';
import { createLeaderboards, type Leaderboards } from './progression/leaderboard';
import type { QuestionDeps } from './questions/types';
import type { StatsDeps } from './stats/types';

export interface ServicesInput {
  db: Db;
  mailer: Mailer;
  auth: AuthConfig;
  /** Zeitzone der Instanz: Tagesserien, Wochenrangliste und „heute gespielt“ rechnen alle in ihr. */
  timeZone?: string;
  games?: Partial<Omit<GamesConfig, 'timeZone'>>;
  maxPendingPerAuthor?: number;
  notifier?: Notifier;
  /** Uhr und Zufall für alle Module; in Tests austauschbar. */
  now?: () => Date;
  rng?: () => number;
}

/** Alle Module der Instanz, verdrahtet mit derselben Datenbank, Uhr, Zufallsquelle und Zeitzone. */
export interface Services {
  db: Db;
  now: () => Date;
  timeZone: string;
  auth: AuthDeps;
  games: GameDeps;
  questions: QuestionDeps;
  stats: StatsDeps;
  /** Ranglisten mit kurzem Cache (siehe `createLeaderboards`). */
  leaderboards: Leaderboards;
}

/**
 * Baut die Module einer Instanz aus einer Konfiguration. Server und Tests gehen beide hierüber,
 * damit keine Einstellung (Zeitzone, Uhr) nur in einem Teil ankommt.
 */
export function createServices(input: ServicesInput): Services {
  const now = input.now ?? (() => new Date());
  const timeZone = input.timeZone ?? DEFAULT_TIME_ZONE;
  const { db, rng } = input;
  return {
    db,
    now,
    timeZone,
    auth: { db, mailer: input.mailer, config: input.auth, now, rng, timeZone },
    games: { db, now, rng, notifier: input.notifier, config: { ...input.games, timeZone } },
    questions: {
      db,
      now,
      maxPendingPerAuthor: input.maxPendingPerAuthor,
      minQuestionsPerCategory: input.games?.minQuestionsPerCategory,
    },
    stats: { db, now },
    leaderboards: createLeaderboards({ db, now, timeZone }),
  };
}
