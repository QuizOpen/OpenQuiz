import type { Role, ReportReason } from '@openquiz/core';
import type { Db } from '../db/types';
import { DomainError } from '../errors';
import type { Message, MessageParams } from '../messages';
import type { QuestionStats } from '../stats/types';

export type QuestionErrorCode =
  | 'forbidden'
  | 'not_found'
  | 'invalid_input'
  | 'invalid_state'
  | 'limit_reached'
  | 'not_seen';

export class QuestionError extends DomainError<QuestionErrorCode> {
  constructor(code: QuestionErrorCode, message: Message, params?: MessageParams) {
    super(code, message, params);
    this.name = 'QuestionError';
  }
}

export interface QuestionDeps {
  db: Db;
  now?: () => Date;
  /** Max. gleichzeitig offene Beiträge pro Autor. */
  maxPendingPerAuthor?: number;
  /** Wie in der Spiel-Konfiguration: Meldungen sperren eine Kategorie nie darunter. */
  minQuestionsPerCategory?: number;
}

export interface QuestionContent {
  text: string;
  answers: [string, string, string, string];
  correctIndex: number;
  source: string | null;
}

export interface QuestionInput extends Partial<Pick<QuestionContent, 'source'>> {
  text: string;
  answers: string[];
  correctIndex: number;
}

export { QUESTION_STATUSES, type QuestionStatus } from '@openquiz/core';
import type { ContributionStatus, QuestionStatus } from '@openquiz/core';

export interface ContributionItem {
  id: string;
  kind: 'new_question' | 'correction';
  questionId: string;
  categoryId: string;
  language: string;
  author: { id: string; nickname: string };
  createdAt: Date;
  proposed: QuestionContent;
  /** Aktuelle Fassung bei Korrekturen, sonst `null`. */
  current: QuestionContent | null;
  /** Wie die aktuelle Fassung bisher beantwortet wurde (Korrekturen), sonst `null`. */
  stats: QuestionStats | null;
}

export interface QuestionReporter {
  nickname: string;
  isGuest: boolean;
  gamesPlayed: number;
  reason: ReportReason;
  /** Gewicht dieser Meldung, siehe `reportWeight` in core. */
  weight: number;
  reportedAt: Date;
}

/** Frage mit offenen Meldungen (seit der letzten Prüfung), gesperrt oder noch im Spiel. */
export interface ReportedQuestionItem {
  questionId: string;
  categoryId: string;
  language: string;
  content: QuestionContent;
  /** Gesperrt, weil die Meldeschwelle erreicht wurde. */
  locked: boolean;
  reports: { reason: ReportReason; count: number }[];
  reportCount: number;
  /** Wer gemeldet hat, älteste Meldung zuerst; nur für Admins, sonst `null`. */
  reporters: QuestionReporter[] | null;
  /** Summe der Meldegewichte; Gäste mit wenigen Partien zählen 0. */
  weight: number;
  /** Offene Korrekturen anderer Autoren; sie stehen oben bei den Beiträgen zur Freigabe. */
  pendingCorrections: number;
  /** Der Betrachter hat selbst schon eine Korrektur offen (ein anderer Reviewer muss sie freigeben). */
  ownCorrectionPending: boolean;
  stats: QuestionStats | null;
}

export interface ReviewQueue {
  contributions: ContributionItem[];
  reportedQuestions: ReportedQuestionItem[];
}

export interface MyContribution {
  id: string;
  kind: 'new_question' | 'correction';
  status: ContributionStatus;
  questionId: string;
  text: string;
  reviewNote: string | null;
  createdAt: Date;
}

/** Reihenfolge der Fragen in der Administration. */
export const ADMIN_QUESTION_SORTS = ['newest', 'oldest', 'plays_desc', 'plays_asc', 'reports'] as const;
export type AdminQuestionSort = (typeof ADMIN_QUESTION_SORTS)[number];

export interface AdminQuestion {
  id: string;
  categoryId: string;
  language: string;
  status: QuestionStatus;
  origin: string;
  content: QuestionContent;
  reportCount: number;
  /** In wie vielen Runden die Frage (in irgendeiner Fassung) beantwortet wurde. */
  plays: number;
  stats: QuestionStats | null;
  createdAt: Date;
}

export interface RoleInfo {
  role: Role;
  /** Fortschritt zur nächsten Stufe, für die Anzeige im Profil. */
  progress: {
    gamesPlayed: number;
    accountAgeDays: number;
    acceptedContributions: number;
    acceptanceRate: number;
  };
}
