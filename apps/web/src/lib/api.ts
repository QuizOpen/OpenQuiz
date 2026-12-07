/** Dünner Client für die OpenQuiz-API. Funktioniert im Browser (Cookie) und in der App (Bearer-Token). */

import { i18n, t } from './i18n.svelte';

export const APP_MODE = import.meta.env.VITE_TARGET === 'app';

const SERVER_KEY = 'oq_server';
const TOKEN_KEY = 'oq_token';

const storage = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage);

/** Standardserver der App, wenn beim Bauen kein VITE_API_BASE angegeben ist. */
export const DEFAULT_APP_SERVER = 'https://openquiz.majestixx.de';

/** Basis-URL des Servers. Im Browser leer (gleicher Ursprung); in der App einstellbar. */
export function serverUrl(): string {
  const stored = storage()?.getItem(SERVER_KEY);
  const configured = stored ?? import.meta.env.VITE_API_BASE ?? (APP_MODE ? DEFAULT_APP_SERVER : '');
  return String(configured).replace(/\/$/, '');
}

export function setServerUrl(url: string): void {
  storage()?.setItem(SERVER_KEY, url.trim().replace(/\/$/, ''));
  storage()?.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Aktuelles Token der App (für den nativen Hintergrund-Abruf). */
export function currentToken(): string | null {
  return APP_MODE ? (storage()?.getItem(TOKEN_KEY) ?? null) : null;
}

export function storeToken(token: string | undefined): void {
  if (APP_MODE && token) storage()?.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  storage()?.removeItem(TOKEN_KEY);
}

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'accept-language': i18n.lang };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const token = APP_MODE ? storage()?.getItem(TOKEN_KEY) : null;
  if (token) headers.authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${serverUrl()}/api${path}`, {
      method,
      headers,
      credentials: APP_MODE ? 'omit' : 'include',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network', t('api.network'));
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const e = data?.error;
    throw new ApiError(res.status, e?.code ?? 'error', e?.message ?? t('api.unknown'));
  }
  return data as T;
}

// --- Typen der API-Antworten ----------------------------------------------

export interface Account {
  id: string;
  nickname: string;
  avatar: string | null;
  email: string | null;
  isGuest: boolean;
  isAdmin: boolean;
  elo: number;
  xp: number;
  gamesPlayed: number;
  streakDays: number;
  playedToday: boolean;
  level: { level: number; xp: number; into: number; span: number; fraction: number };
}

export interface Opponent {
  id: string;
  nickname: string;
  avatar: string | null;
  isGuest: boolean;
}

export interface Answer {
  questionId: string;
  choice: number | null;
  correct: boolean;
  elapsedMs: number;
  correctIndex?: number;
}

export interface RoundView {
  chooser: 0 | 1;
  categoryChoices: string[];
  categoryId: string | null;
  questionIds: string[];
  myAnswers: Answer[];
  opponentAnswers: Answer[] | null;
}

export interface Turn {
  slot: 0 | 1;
  action: 'choose_category' | 'answer';
  roundIndex: number;
  questionIndex?: number;
}

export interface GameView {
  status: string;
  mySlot: 0 | 1;
  winner: 0 | 1 | 'draw' | null;
  scores: [number, number];
  rounds: RoundView[];
  turn: Turn | null;
}

export interface GameDetail {
  id: string;
  status: 'waiting' | 'active' | 'finished' | 'forfeited';
  mode: 'friend' | 'random';
  inviteCode: string | null;
  opponent: Opponent | null;
  view: GameView | null;
  categories: Record<string, string>;
  eloChange: number | null;
  lastActivityAt: string;
}

export interface GameSummary {
  id: string;
  status: GameDetail['status'];
  mode: GameDetail['mode'];
  inviteCode: string | null;
  opponent: Opponent | null;
  myTurn: boolean;
  scores: [number, number] | null;
  mySlot: 0 | 1;
  winner: 0 | 1 | 'draw' | null;
  lastActivityAt: string;
}

export interface Question {
  questionId: string;
  roundIndex: number;
  questionIndex: number;
  totalQuestions: number;
  categoryId: string;
  text: string;
  answers: string[];
  secondsLimit: number;
  secondsLeft: number;
}

export interface AnswerOutcome {
  correct: boolean;
  timedOut: boolean;
  correctIndex: number;
  game: GameDetail;
}

export type Role = 'player' | 'author' | 'reviewer' | 'admin';

export interface RoleProgress {
  gamesPlayed: number;
  accountAgeDays: number;
  acceptedContributions: number;
  acceptanceRate: number;
}

export interface Category {
  id: string;
  name: string;
}

export interface QuestionContent {
  text: string;
  answers: [string, string, string, string];
  correctIndex: number;
  difficulty: 'easy' | 'medium' | 'hard';
  source: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  accountId: string;
  nickname: string;
  avatar: string | null;
  isGuest: boolean;
  value: number;
  isMe: boolean;
}

export interface Leaderboard {
  kind: 'weekly' | 'elo' | 'authors';
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  total: number;
  around: LeaderboardEntry[];
  since: string | null;
  minGames: number;
}
