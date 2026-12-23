import { GAME_CONFIG, type DuelKind, type EstimateScale, type PlayerView } from '@openquiz/core';
import type { ClubResult } from '../clubs/types';
import type { MasteryAward } from '../progression/mastery';
import type { Db } from '../db/types';
import { DomainError } from '../errors';
import type { Message, MessageParams } from '../messages';
import type { HeadToHead } from '../progression/player-stats';
import type { OpenQuestionImage } from '../questions/images';

export type GameErrorCode =
  | 'not_found'
  | 'forbidden'
  | 'invalid_state'
  | 'update_required'
  | 'limit_reached'
  | 'blocked'
  | 'not_enough_questions'
  | 'self_join'
  | 'expired'
  | 'rule_violation';

export class GameError extends DomainError<GameErrorCode> {
  constructor(code: GameErrorCode, message: Message, params?: MessageParams) {
    super(code, message, params);
    this.name = 'GameError';
  }
}

/** Benachrichtigungen, die zu einer Partie gehören. */
export type GameNotificationKind = 'game_started' | 'your_turn' | 'reminder' | 'game_finished' | 'idle' | 'last_call' | 'streak';

export type NotificationKind = GameNotificationKind | 'club_invitation';

export type NotificationEvent =
  | { accountId: string; kind: GameNotificationKind; gameId: string }
  | { accountId: string; kind: 'club_invitation'; invitationId: string };

/** Wird vom Benachrichtigungsdienst (Web-Push, UnifiedPush, FCM) implementiert. */
export interface Notifier {
  notify(event: NotificationEvent): Promise<void>;
}

/** Sprachen, in denen Partien gespielt werden können. */
export const GAME_LANGUAGES = ['de', 'en'] as const;

export interface GamesConfig {
  /** Sprache, wenn der Client keine (unterstützte) angibt. */
  language: string;
  /** Zeitzone für Tagesserien und Wochenrangliste. */
  timeZone: string;
  /** Kategorien brauchen mindestens so viele freigegebene Fragen, um angeboten zu werden. */
  minQuestionsPerCategory: number;
  maxActiveGamesGuest: number;
  maxActiveGamesRegistered: number;
  /** Nach so vielen Tagen verfällt eine nicht angenommene Einladung. */
  inviteTtlDays: number;
  /** So lange steht ein ungesehenes Ergebnis als neu auf der Startseite, danach nur noch unter den beendeten. */
  newResultDays: number;
}

export const DEFAULT_GAMES_CONFIG: GamesConfig = {
  language: 'de',
  timeZone: 'Europe/Berlin',
  minQuestionsPerCategory: 6,
  maxActiveGamesGuest: GAME_CONFIG.maxActiveGamesGuest,
  maxActiveGamesRegistered: GAME_CONFIG.maxActiveGamesRegistered,
  inviteTtlDays: 7,
  newResultDays: 7,
};

export interface GameDeps {
  db: Db;
  config?: Partial<GamesConfig>;
  now?: () => Date;
  rng?: () => number;
  notifier?: Notifier;
}

export interface OpponentInfo {
  id: string;
  nickname: string;
  avatar: string | null;
  /** Serientage, wenn eine Flamme am Avatar brennt, sonst 0. */
  flame: number;
  isGuest: boolean;
}

export interface GameDetail {
  id: string;
  status: 'waiting' | 'active' | 'finished' | 'forfeited' | 'cancelled';
  mode: 'friend' | 'random';
  inviteCode: string | null;
  /** Die Partie ist eine Revanche. */
  rematch: boolean;
  /** Herausforderung aus einem Club; `clubName` ist `null`, wenn der Club aufgelöst wurde. */
  challenge: { clubName: string | null } | null;
  /** Was die beendete Partie in den Clubs des Spielers gebracht hat; sonst leer. */
  clubResults: ClubResult[];
  /** Meisterschafts-Stufen, die der Spieler mit dieser Partie erreicht hat; sonst leer. */
  mastery: MasteryAward[];
  /** Abgebrochen durch Verfall vor der ersten gemeinsamen Runde (sonst bei `cancelled`: abgelehnt). */
  lapsed: boolean;
  /** Der Spieler ist zur Revanche oder aus einem Club herausgefordert, hat noch nicht gespielt und kann ablehnen. */
  canDeclineRematch: boolean;
  /** `null`, wenn der Gegner (noch) fehlt oder sein Konto gelöscht wurde. */
  opponent: OpponentInfo | null;
  /** Der Gegner steht in der Freundesliste des Spielers. */
  opponentIsFriend: boolean;
  /** Bilanz gegen den Gegner, diese Partie eingerechnet; erst beim Ergebnis, sonst `null`. */
  record: HeadToHead | null;
  view: PlayerView | null;
  categories: Record<string, string>;
  /** Elo-Änderung des Spielers nach einer beendeten Partie. */
  eloChange: number | null;
  lastActivityAt: Date;
}

export interface GameSummary {
  id: string;
  status: GameDetail['status'];
  mode: GameDetail['mode'];
  lapsed: GameDetail['lapsed'];
  /** Aus einem Club gestartet. */
  clubChallenge: boolean;
  /** Aus dieser Partie ist eine Revanche entstanden, die läuft oder zu Ende gespielt wurde (nicht abgebrochen). */
  rematched: boolean;
  inviteCode: string | null;
  opponent: OpponentInfo | null;
  myTurn: boolean;
  scores: [number, number] | null;
  mySlot: 0 | 1;
  winner: 0 | 1 | 'draw' | null;
  /** Die Partie ist zu Ende und der Spieler hat das Ergebnis noch nicht gesehen (höchstens `newResultDays` lang). */
  newResult: boolean;
  lastActivityAt: Date;
}

export interface QuestionForPlayer {
  questionId: string;
  roundIndex: number;
  questionIndex: number;
  totalQuestions: number;
  categoryId: string;
  text: string;
  answers: string[];
  /** Nur bei Bildfragen, ohne alles, was die Lösung verraten könnte. */
  image: OpenQuestionImage | null;
  /** Nur bei Schätzfragen: der Regler, ohne den richtigen Wert. `answers` ist dann leer. */
  estimate: EstimateScale | null;
  /** Reihenfolge-Frage: Die `answers` sind zu sortieren, statt eine zu wählen. */
  ordering: boolean;
  /** Bei Duellfragen die Art; eine Zoomfrage zeigt ihr Bild erst als Ausschnitt. Sonst `null`. */
  duel: DuelKind | null;
  secondsLimit: number;
  secondsLeft: number;
}
