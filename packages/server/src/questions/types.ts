import type { Role, ReportReason } from '@openquiz/core';
import type { Db } from '../db/types';

export type QuestionErrorCode =
  | 'forbidden'
  | 'not_found'
  | 'invalid_input'
  | 'invalid_state'
  | 'limit_reached'
  | 'not_seen';

export class QuestionError extends Error {
  constructor(
    public readonly code: QuestionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'QuestionError';
  }
}

export interface QuestionDeps {
  db: Db;
  now?: () => Date;
  /** Max. gleichzeitig offene Beiträge pro Autor. */
  maxPendingPerAuthor?: number;
}

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface QuestionContent {
  text: string;
  answers: [string, string, string, string];
  correctIndex: number;
  difficulty: Difficulty;
  source: string | null;
}

export interface QuestionInput extends Partial<Pick<QuestionContent, 'difficulty' | 'source'>> {
  text: string;
  answers: string[];
  correctIndex: number;
}

export type QuestionStatus = 'unverified' | 'pending' | 'approved' | 'locked' | 'removed';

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
  /** Summe der Meldegewichte; Gäste mit wenigen Partien zählen 0. */
  weight: number;
}

export interface ReviewQueue {
  contributions: ContributionItem[];
  reportedQuestions: ReportedQuestionItem[];
}

export interface MyContribution {
  id: string;
  kind: 'new_question' | 'correction';
  status: 'pending' | 'accepted' | 'rejected';
  questionId: string;
  text: string;
  reviewNote: string | null;
  createdAt: Date;
}

export interface AdminQuestion {
  id: string;
  categoryId: string;
  language: string;
  status: QuestionStatus;
  origin: string;
  content: QuestionContent;
  reportCount: number;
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
