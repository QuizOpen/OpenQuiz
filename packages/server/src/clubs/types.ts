import { DomainError } from '../errors';
import type { Message, MessageParams } from '../messages';
import type { OpponentInfo } from '../games/types';

export type ClubErrorCode = 'not_found' | 'forbidden' | 'invalid_state' | 'limit_reached' | 'invalid_club_name' | 'rule_violation';

export class ClubError extends DomainError<ClubErrorCode> {
  constructor(code: ClubErrorCode, message: Message, params?: MessageParams) {
    super(code, message, params);
    this.name = 'ClubError';
  }
}

/** Ein Club in der Liste des Spielers, mit seinem Stand in der laufenden Woche. */
export interface ClubSummary {
  id: string;
  name: string;
  language: string;
  memberCount: number;
  /** Platz in dieser Woche; `null` ohne Ligapunkte. */
  weekRank: number | null;
  weekPoints: number;
}

export interface ClubMember extends OpponentInfo {
  isMe: boolean;
  isFounder: boolean;
  /** Laufende Freundespartie zwischen dem Betrachter und diesem Mitglied. */
  gameId: string | null;
  /** Ob der Betrachter dieses Mitglied herausfordern kann: nicht sich selbst und niemanden, mit dem eine Blockierung besteht. */
  canChallenge: boolean;
  weekPoints: number;
  weekRank: number | null;
  totalPoints: number;
  totalRank: number | null;
}

export interface ClubDetail {
  id: string;
  name: string;
  language: string;
  /** Der Betrachter verwaltet den Club. */
  isFounder: boolean;
  inviteCode: string;
  /** In Beitrittsreihenfolge; sortiert wird je nach gewählter Rangliste. */
  members: ClubMember[];
  /** Die Mitglieder mit den meisten Ligapunkten der Vorwoche; `null`, wenn niemand gepunktet hat. */
  lastWeek: { points: number; winners: OpponentInfo[] } | null;
}

/** Vorschau des Clublinks; verlangt kein Konto. */
export interface ClubInvite {
  name: string;
  language: string;
  memberCount: number;
  full: boolean;
  /** Gesetzt, wenn der Betrachter schon Mitglied ist. */
  clubId: string | null;
}

/** Einer der eigenen Clubs im Menü eines Freundes. `invited` gilt auch nach einer Absage. */
export interface InvitableClub {
  id: string;
  name: string;
  state: 'invitable' | 'invited' | 'member' | 'full';
}

/** Eine offene Einladung an den Spieler. */
export interface ClubInvitation {
  id: string;
  club: { name: string; language: string; memberCount: number; full: boolean };
  inviter: OpponentInfo;
}

/** Was eine beendete Partie in einem Club gebracht hat; `points: null` heißt über der Wochengrenze. */
export interface ClubResult {
  clubId: string;
  name: string;
  points: number | null;
}
