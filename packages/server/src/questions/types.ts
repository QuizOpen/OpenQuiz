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
  author: { id: string; nickname: string };
  createdAt: Date;
  proposed: QuestionContent;
  /** Aktuelle Fassung bei Korrekturen, sonst `null`. */
  current: QuestionContent | null;
}

export interface LockedQuestionItem {
  questionId: string;
  categoryId: string;
  content: QuestionContent;
  reports: { reason: ReportReason; count: number }[];
  weight: number;
}

export interface ReviewQueue {
  contributions: ContributionItem[];
  lockedQuestions: LockedQuestionItem[];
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
