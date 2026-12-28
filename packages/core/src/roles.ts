import { DEFAULT_ROLE_THRESHOLDS, type RoleThresholds } from './config';

export type Role = 'player' | 'author' | 'reviewer' | 'admin';

export type Action =
  | 'play'
  | 'report_question'
  | 'submit_question'
  | 'propose_correction'
  | 'review_submission'
  | 'manage_questions'
  | 'delete_question'
  | 'manage_users';

export interface Profile {
  isGuest: boolean;
  isAdmin: boolean;
  /** Von einem Admin zum Reviewer ernannt. */
  isReviewer: boolean;
  createdAt: number;
  gamesPlayed: number;
  acceptedContributions: number;
  rejectedContributions: number;
}

const DAY_MS = 86_400_000;

export function acceptanceRate(profile: Pick<Profile, 'acceptedContributions' | 'rejectedContributions'>): number {
  const decided = profile.acceptedContributions + profile.rejectedContributions;
  return decided === 0 ? 0 : profile.acceptedContributions / decided;
}

/**
 * Berechnet die Rolle. Gäste bleiben immer Spieler, Admin wird nur manuell vergeben.
 * Reviewer ergibt sich von selbst oder durch Ernennung; die Ernennung braucht keine Voraussetzungen.
 */
export function computeRole(
  profile: Profile,
  now: number,
  thresholds: RoleThresholds = DEFAULT_ROLE_THRESHOLDS,
): Role {
  if (profile.isGuest) return 'player';
  if (profile.isAdmin) return 'admin';
  if (profile.isReviewer) return 'reviewer';

  const ageDays = (now - profile.createdAt) / DAY_MS;
  const isAuthor =
    profile.gamesPlayed >= thresholds.author.minGames && ageDays >= thresholds.author.minAccountAgeDays;
  if (!isAuthor) return 'player';

  const qualifies =
    profile.acceptedContributions >= thresholds.reviewer.minAcceptedContributions &&
    acceptanceRate(profile) >= thresholds.reviewer.minAcceptanceRate;
  return qualifies ? 'reviewer' : 'author';
}

const PERMISSIONS: Record<Role, ReadonlySet<Action>> = {
  player: new Set<Action>(['play', 'report_question']),
  author: new Set<Action>(['play', 'report_question', 'submit_question', 'propose_correction']),
  reviewer: new Set<Action>([
    'play',
    'report_question',
    'submit_question',
    'propose_correction',
    'review_submission',
  ]),
  admin: new Set<Action>([
    'play',
    'report_question',
    'submit_question',
    'propose_correction',
    'review_submission',
    'manage_questions',
    'delete_question',
    'manage_users',
  ]),
};

export function can(role: Role, action: Action): boolean {
  return PERMISSIONS[role].has(action);
}

/** Alles, was die Rolle darf; die Oberfläche richtet sich danach statt nach der Rolle. */
export function permissionsOf(role: Role): Action[] {
  return [...PERMISSIONS[role]];
}

/** Vier-Augen-Prinzip: Beiträge dürfen nicht vom eigenen Autor freigegeben werden. */
export function canReviewSubmission(role: Role, reviewerId: string, authorId: string): boolean {
  return can(role, 'review_submission') && reviewerId !== authorId;
}
