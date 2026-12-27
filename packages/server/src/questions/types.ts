import type { Estimate, Role, ReportReason } from '@openquiz/core';
import type { Db } from '../db/types';
import { DomainError } from '../errors';
import type { Message, MessageParams } from '../messages';
import type { QuestionStats } from '../stats/types';
import type { QuestionImage } from './images';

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
  /** Vier Antworten; bei Schätzfragen keine. */
  answers: string[];
  /** Bei Schätzfragen ohne Bedeutung (0). */
  correctIndex: number;
  source: string | null;
  /** Nur bei Bildfragen. Ein Beitrag kann den Alternativtext ändern, das Bild nicht. */
  image: QuestionImage | null;
  /** Nur bei **Schätzfragen**: richtiger Wert und Regler. */
  estimate: Estimate | null;
  /**
   * Nur bei Reihenfolge-Fragen: der Wert je Eintrag (Jahr, Höhe …). `answers` steht dann in der richtigen Folge,
   * `correctIndex` ist 0.
   */
  values: string[] | null;
}

export interface QuestionInput extends Partial<Pick<QuestionContent, 'source'>> {
  text: string;
  answers: string[];
  correctIndex: number;
  /** Neuer Alternativtext einer Bildfrage; ohne Angabe bleibt der bisherige. */
  imageAlt?: string | null;
  /** Richtiger Wert und Regler einer Schätzfrage; `answers` bleibt dann leer. */
  estimate?: Estimate | null;
  /** Werte einer Reihenfolge-Frage; ohne Angabe bleiben bei einer Korrektur die bisherigen. */
  values?: string[] | null;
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
  comment: string | null;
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
  /** Kommentare der Meldungen ohne Namen, älteste zuerst; für alle, die prüfen. */
  comments: { reason: ReportReason; text: string }[];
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

/** Eigener Beitrag, der auf Prüfung wartet; nur zum Ansehen. */
export type OwnContributionItem = Pick<ContributionItem, 'id' | 'kind' | 'categoryId' | 'language' | 'createdAt' | 'proposed' | 'current'>;

export interface ReviewQueue {
  contributions: ContributionItem[];
  own: OwnContributionItem[];
  reportedQuestions: ReportedQuestionItem[];
  /** Es liegt mehr vor, als `contributions` und `reportedQuestions` zeigen (je höchstens 100). */
  truncated: boolean;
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

/** Nur gemeldete Fragen oder nur solche mit offener Korrektur. */
export const ADMIN_QUESTION_ONLY = ['reported', 'correction'] as const;
export type AdminQuestionOnly = (typeof ADMIN_QUESTION_ONLY)[number];

export interface AdminQuestion {
  id: string;
  categoryId: string;
  language: string;
  status: QuestionStatus;
  origin: string;
  content: QuestionContent;
  reportCount: number;
  /** Offene Korrekturen, älteste zuerst; `own`: vom Betrachter selbst. */
  corrections: { id: string; own: boolean; author: string; proposed: QuestionContent }[];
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
