import { DEFAULT_REPORT_CONFIG, type ReportConfig } from './config';
import { XP } from './progression';
import { protectionEnd } from './reports';

/**
 * Lebenszyklus einer Frage und Folgen einer Entscheidung über einen Beitrag, rein berechnet.
 * Der Server liest den Stand, fragt hier, was passieren soll, und schreibt das Ergebnis.
 */

export const QUESTION_STATUSES = ['unverified', 'pending', 'approved', 'locked', 'removed'] as const;
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];

export type ContributionKind = 'new_question' | 'correction';
/** `withdrawn`: der Autor (als Admin) hat seinen eigenen Beitrag zurückgezogen; zählt nicht zur Annahmequote. */
export type ContributionStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn';

/** Eine gesperrte Frage geht wieder ins Spiel: Ihre Meldungen sind erledigt, die Schutzfrist beginnt. */
export interface LockRelease {
  status: 'approved';
  protectedUntil: number;
  reportsResetAt: number;
}

export function releaseLock(now: number, config: ReportConfig = DEFAULT_REPORT_CONFIG): LockRelease {
  return { status: 'approved', protectedUntil: protectionEnd(now, config), reportsResetAt: now };
}

export interface DecisionInput {
  kind: ContributionKind;
  authorId: string;
  /** Wer entscheidet: ein Reviewer oder ein Admin, der den Status direkt setzt. */
  actorId: string;
  accepted: boolean;
}

export interface DecisionEffects {
  status: Exclude<ContributionStatus, 'pending'>;
  /** Prüfer des Beitrags; `null`, wenn der Autor selbst handelt (Vier-Augen-Prinzip, ADR 0001). */
  reviewerId: string | null;
  /** Welcher Zähler der Annahmequote des Autors steigt; `null`, wenn die Entscheidung nicht zählt. */
  counts: 'accepted' | 'rejected' | null;
  xp: { amount: number; reason: 'contribution' | 'correction' } | null;
  /** Neuer Status der Frage (nur bei neuen Fragen; Korrekturen ändern die Fassung). */
  questionStatus: 'approved' | 'removed' | null;
  /** Angenommene Korrektur: ihre Fassung gilt ab jetzt, offene Korrekturen derselben Frage sind überholt. */
  appliesCorrection: boolean;
}

/**
 * Was eine Entscheidung über einen Beitrag bewirkt. Entscheidet der Autor selbst (nur Admins über
 * eigene Einreichungen), ist das eine Handlung des Autors, keine Prüfung: kein Prüfer, kein XP,
 * keine Zählung, und eine Ablehnung heißt „zurückgezogen“.
 */
export function decideContribution(input: DecisionInput): DecisionEffects {
  const own = input.actorId === input.authorId;
  const isNew = input.kind === 'new_question';
  const reward = isNew
    ? { amount: XP.contributionAccepted, reason: 'contribution' as const }
    : { amount: XP.correctionAccepted, reason: 'correction' as const };
  return {
    status: input.accepted ? 'accepted' : own ? 'withdrawn' : 'rejected',
    reviewerId: own ? null : input.actorId,
    counts: own ? null : input.accepted ? 'accepted' : 'rejected',
    xp: input.accepted && !own ? reward : null,
    questionStatus: isNew ? (input.accepted ? 'approved' : 'removed') : null,
    appliesCorrection: !isNew && input.accepted,
  };
}

export type AdminStatusChange =
  /** Die offene Einreichung wird mit entschieden; sie setzt auch den Status der Frage. */
  | { kind: 'decide_submission'; accepted: boolean }
  /** Wie „Sperre aufheben“ im Review. */
  | { kind: 'release_lock' }
  | { kind: 'set_status'; status: QuestionStatus }
  /** „In Prüfung“ ohne offene Einreichung: Die Frage tauchte danach in keiner Liste auf. */
  | { kind: 'not_allowed' };

/** Was es bedeutet, wenn ein Admin den Status einer Frage direkt setzt. */
export function adminStatusChange(current: QuestionStatus, target: QuestionStatus, hasOpenSubmission: boolean): AdminStatusChange {
  if (target === 'pending' && !hasOpenSubmission) return { kind: 'not_allowed' };
  if (hasOpenSubmission && (target === 'approved' || target === 'removed')) {
    return { kind: 'decide_submission', accepted: target === 'approved' };
  }
  if (target === 'approved' && current === 'locked') return { kind: 'release_lock' };
  return { kind: 'set_status', status: target };
}
