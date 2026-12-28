import {
  DEFAULT_ROLE_THRESHOLDS,
  acceptanceRate,
  can,
  computeRole,
  type Action,
  type Profile,
  type Role,
  type RoleThresholds,
} from '@openquiz/core';
import type { Queryable } from '../db/types';
import type { Message } from '../messages';
import { QuestionError, type QuestionDeps, type RoleInfo } from './types';

export const nowOf = (deps: Pick<QuestionDeps, 'now'>): Date => (deps.now ?? (() => new Date()))();

/** Schwellen aus der Tabelle `settings` (Schlüssel `role_thresholds`), sonst die Standardwerte. */
export async function loadThresholds(db: Queryable): Promise<RoleThresholds> {
  const { rows } = await db.query<{ value: Partial<RoleThresholds> }>(
    "SELECT value FROM settings WHERE key = 'role_thresholds'",
  );
  const v = rows[0]?.value ?? {};
  return {
    author: { ...DEFAULT_ROLE_THRESHOLDS.author, ...v.author },
    reviewer: { ...DEFAULT_ROLE_THRESHOLDS.reviewer, ...v.reviewer },
  };
}

export async function loadProfile(db: Queryable, accountId: string): Promise<Profile> {
  const { rows } = await db.query<Record<string, any>>(
    `SELECT is_guest, is_admin, is_reviewer, created_at, games_played, accepted_contributions, rejected_contributions
       FROM accounts WHERE id = $1 AND deleted_at IS NULL`,
    [accountId],
  );
  const r = rows[0];
  if (!r) throw new QuestionError('forbidden', 'Konto nicht gefunden');
  return {
    isGuest: r.is_guest,
    isAdmin: r.is_admin,
    isReviewer: r.is_reviewer,
    createdAt: new Date(r.created_at).getTime(),
    gamesPlayed: r.games_played,
    acceptedContributions: r.accepted_contributions,
    rejectedContributions: r.rejected_contributions,
  };
}

export async function getRoleInfo(deps: QuestionDeps, accountId: string): Promise<RoleInfo> {
  const profile = await loadProfile(deps.db, accountId);
  const now = nowOf(deps).getTime();
  const role = computeRole(profile, now, await loadThresholds(deps.db));
  return {
    role,
    progress: {
      gamesPlayed: profile.gamesPlayed,
      accountAgeDays: Math.floor((now - profile.createdAt) / 86_400_000),
      acceptedContributions: profile.acceptedContributions,
      acceptanceRate: Math.round(acceptanceRate(profile) * 100) / 100,
    },
  };
}

const MESSAGES: Partial<Record<Action, Message>> = {
  submit_question: 'Fragen einreichen darfst du ab {games} Partien mit einem gesicherten Konto, das mindestens {days} Tage alt ist.',
  propose_correction: 'Korrekturen darfst du ab {games} Partien mit einem gesicherten Konto, das mindestens {days} Tage alt ist.',
  review_submission: 'Beiträge prüfen dürfen Reviewer.',
  manage_questions: 'Das dürfen nur Admins.',
  delete_question: 'Das dürfen nur Admins.',
  manage_users: 'Das dürfen nur Admins.',
};

/**
 * `computeRole` als SQL-Ausdruck über die Spalten von `accounts`, damit sich vor `LIMIT` nach der Rolle filtern
 * lässt. Ändern sich die Regeln dort, ändern sie sich hier mit (questions.test.ts vergleicht beide).
 * `param` legt einen Wert als Platzhalter an.
 */
export function roleSql(thresholds: RoleThresholds, now: Date, param: (value: unknown) => string): string {
  const { author, reviewer } = thresholds;
  const oldEnough = new Date(now.getTime() - author.minAccountAgeDays * 86_400_000);
  return `CASE
    WHEN is_guest THEN 'player'
    WHEN is_admin THEN 'admin'
    WHEN is_reviewer THEN 'reviewer'
    WHEN games_played < ${param(author.minGames)} OR created_at > ${param(oldEnough)} THEN 'player'
    WHEN accepted_contributions >= ${param(reviewer.minAcceptedContributions)}
     AND COALESCE(accepted_contributions::float8 / NULLIF(accepted_contributions + rejected_contributions, 0), 0)
         >= ${param(reviewer.minAcceptanceRate)}::float8 THEN 'reviewer'
    ELSE 'author'
  END`;
}

/** Prüft die Berechtigung und liefert die Rolle zurück. Die Meldung nennt die eingestellten Schwellen. */
export async function requirePermission(deps: QuestionDeps, accountId: string, action: Action): Promise<Role> {
  const profile = await loadProfile(deps.db, accountId);
  const thresholds = await loadThresholds(deps.db);
  const role = computeRole(profile, nowOf(deps).getTime(), thresholds);
  if (!can(role, action)) {
    throw new QuestionError('forbidden', MESSAGES[action] ?? 'Dazu fehlt dir die Berechtigung', {
      games: thresholds.author.minGames,
      days: thresholds.author.minAccountAgeDays,
    });
  }
  return role;
}
