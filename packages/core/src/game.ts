import { GAME_CONFIG } from './config';
import type { PoolQuestion } from './selection';

export type Slot = 0 | 1;
export type GameMode = 'friend' | 'random';
export type GameStatus = 'active' | 'finished' | 'forfeited';
export type Winner = Slot | 'draw' | null;

export interface AnswerRecord {
  questionId: string;
  /** null = Zeitablauf (zählt als falsch). */
  choice: number | null;
  correct: boolean;
  elapsedMs: number;
}

export interface RoundState {
  /** Wer die Kategorie wählt und die Runde zuerst spielt. */
  chooser: Slot;
  categoryChoices: string[];
  categoryId: string | null;
  /** Nur serverseitig: enthält die richtigen Antworten. */
  questions: PoolQuestion[];
  answers: [AnswerRecord[], AnswerRecord[]];
}

export interface GameState {
  id: string;
  players: [string, string];
  mode: GameMode;
  status: GameStatus;
  rounds: RoundState[];
  lastActivityAt: number;
  reminderSent: boolean;
  winner: Winner;
  forfeitedBy: Slot | null;
}

export type Actor =
  | { slot: Slot; action: 'choose_category'; roundIndex: number }
  | { slot: Slot; action: 'answer'; roundIndex: number; questionIndex: number };

export class GameRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameRuleError';
  }
}

/** Der Zustand ist reines JSON, daher genügt ein JSON-Klon (läuft in jeder Umgebung). */
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export const other = (slot: Slot): Slot => (slot === 0 ? 1 : 0);

export interface CreateGameInput {
  id: string;
  players: [string, string];
  mode: GameMode;
  /** Wer die erste Runde beginnt. */
  starter: Slot;
  /** Pro Runde die zur Wahl stehenden Kategorien (vom Server vorab ausgewürfelt). */
  categoryChoices: string[][];
  now: number;
}

export function createGame(input: CreateGameInput): GameState {
  if (input.players[0] === input.players[1]) {
    throw new GameRuleError('Ein Spieler kann nicht gegen sich selbst spielen');
  }
  if (input.categoryChoices.length !== GAME_CONFIG.rounds) {
    throw new GameRuleError(`Es werden ${GAME_CONFIG.rounds} Kategorie-Angebote benötigt`);
  }
  for (const choices of input.categoryChoices) {
    if (choices.length !== GAME_CONFIG.categoryChoices || new Set(choices).size !== choices.length) {
      throw new GameRuleError(`Jede Runde braucht ${GAME_CONFIG.categoryChoices} verschiedene Kategorien`);
    }
  }
  const rounds: RoundState[] = input.categoryChoices.map((choices, index) => ({
    // Die Spieler wechseln sich beim Wählen ab.
    chooser: index % 2 === 0 ? input.starter : other(input.starter),
    categoryChoices: [...choices],
    categoryId: null,
    questions: [],
    answers: [[], []],
  }));
  return {
    id: input.id,
    players: [...input.players],
    mode: input.mode,
    status: 'active',
    rounds,
    lastActivityAt: input.now,
    reminderSent: false,
    winner: null,
    forfeitedBy: null,
  };
}

const roundComplete = (round: RoundState): boolean =>
  round.answers[0].length === GAME_CONFIG.questionsPerRound &&
  round.answers[1].length === GAME_CONFIG.questionsPerRound;

/** Wer ist gerade am Zug und was ist zu tun? `null`, wenn die Partie beendet ist. */
export function currentActor(state: GameState): Actor | null {
  if (state.status !== 'active') return null;
  const roundIndex = state.rounds.findIndex((r) => !roundComplete(r));
  if (roundIndex === -1) return null;
  const round = state.rounds[roundIndex]!;
  if (round.categoryId === null) {
    return { slot: round.chooser, action: 'choose_category', roundIndex };
  }
  const chooserAnswers = round.answers[round.chooser].length;
  if (chooserAnswers < GAME_CONFIG.questionsPerRound) {
    return { slot: round.chooser, action: 'answer', roundIndex, questionIndex: chooserAnswers };
  }
  const second = other(round.chooser);
  return {
    slot: second,
    action: 'answer',
    roundIndex,
    questionIndex: round.answers[second].length,
  };
}

export function slotOf(state: GameState, playerId: string): Slot {
  const slot = state.players.indexOf(playerId);
  if (slot !== 0 && slot !== 1) throw new GameRuleError('Spieler gehört nicht zu dieser Partie');
  return slot;
}

export function scores(state: GameState): [number, number] {
  const total = (slot: Slot) =>
    state.rounds.reduce((sum, r) => sum + r.answers[slot].filter((a) => a.correct).length, 0);
  return [total(0), total(1)];
}

function assertActor(state: GameState, slot: Slot, action: Actor['action']): Actor {
  if (state.status !== 'active') throw new GameRuleError('Die Partie ist bereits beendet');
  const actor = currentActor(state);
  if (!actor) throw new GameRuleError('Es ist kein Zug mehr offen');
  if (actor.slot !== slot) throw new GameRuleError('Du bist nicht am Zug');
  if (actor.action !== action) {
    throw new GameRuleError(
      action === 'choose_category' ? 'Es muss keine Kategorie gewählt werden' : 'Zuerst muss eine Kategorie gewählt werden',
    );
  }
  return actor;
}

/** Der Spieler am Zug wählt eine der angebotenen Kategorien; der Server liefert die Fragen. */
export function chooseCategory(
  state: GameState,
  slot: Slot,
  categoryId: string,
  questions: readonly PoolQuestion[],
  now: number,
): GameState {
  const actor = assertActor(state, slot, 'choose_category');
  const round = state.rounds[actor.roundIndex]!;
  if (!round.categoryChoices.includes(categoryId)) {
    throw new GameRuleError('Diese Kategorie steht in dieser Runde nicht zur Wahl');
  }
  if (questions.length !== GAME_CONFIG.questionsPerRound) {
    throw new GameRuleError(`Es werden ${GAME_CONFIG.questionsPerRound} Fragen benötigt`);
  }
  const used = new Set(state.rounds.flatMap((r) => r.questions.map((q) => q.id)));
  for (const q of questions) {
    if (q.categoryId !== categoryId) throw new GameRuleError('Frage passt nicht zur Kategorie');
    if (used.has(q.id)) throw new GameRuleError('Frage wurde in dieser Partie bereits verwendet');
    if (q.correctIndex < 0 || q.correctIndex >= GAME_CONFIG.answersPerQuestion) {
      throw new GameRuleError('Ungültiger Index der richtigen Antwort');
    }
  }
  if (new Set(questions.map((q) => q.id)).size !== questions.length) {
    throw new GameRuleError('Fragen innerhalb einer Runde müssen verschieden sein');
  }
  const next = clone(state);
  const nextRound = next.rounds[actor.roundIndex]!;
  nextRound.categoryId = categoryId;
  nextRound.questions = questions.map((q) => ({ ...q }));
  next.lastActivityAt = now;
  next.reminderSent = false;
  return next;
}

export interface AnswerInput {
  /** Index 0..3 oder null, wenn der Spieler keine Antwort gegeben hat. */
  choice: number | null;
  /** Vom Server gemessene Zeit seit der Auslieferung der Frage. */
  elapsedMs: number;
}

export interface AnswerResult {
  correct: boolean;
  timedOut: boolean;
  correctIndex: number;
}

export function answerQuestion(
  state: GameState,
  slot: Slot,
  input: AnswerInput,
  now: number,
): { state: GameState; result: AnswerResult } {
  const actor = assertActor(state, slot, 'answer');
  if (actor.action !== 'answer') throw new GameRuleError('Kein Antwort-Zug');
  const { choice, elapsedMs } = input;
  if (choice !== null && (!Number.isInteger(choice) || choice < 0 || choice >= GAME_CONFIG.answersPerQuestion)) {
    throw new GameRuleError('Ungültige Antwort');
  }
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) throw new GameRuleError('Ungültige Zeitangabe');

  const next = clone(state);
  const round = next.rounds[actor.roundIndex]!;
  const question = round.questions[actor.questionIndex]!;
  const limit = GAME_CONFIG.secondsPerQuestion * 1000 + GAME_CONFIG.graceMs;
  const timedOut = choice === null || elapsedMs > limit;
  const correct = !timedOut && choice === question.correctIndex;

  round.answers[slot].push({
    questionId: question.id,
    choice: timedOut ? null : choice,
    correct,
    elapsedMs: Math.min(elapsedMs, limit),
  });
  next.lastActivityAt = now;
  next.reminderSent = false;

  if (next.rounds.every(roundComplete)) finish(next);
  return { state: next, result: { correct, timedOut, correctIndex: question.correctIndex } };
}

function finish(state: GameState): void {
  const [a, b] = scores(state);
  state.status = 'finished';
  state.winner = a === b ? 'draw' : a > b ? 0 : 1;
}

/** Aufgabe: der aufgebende Spieler verliert, der andere gewinnt. */
export function forfeit(state: GameState, slot: Slot, now: number): GameState {
  if (state.status !== 'active') throw new GameRuleError('Die Partie ist bereits beendet');
  const next = clone(state);
  next.status = 'forfeited';
  next.forfeitedBy = slot;
  next.winner = other(slot);
  next.lastActivityAt = now;
  return next;
}

export type InactivityStatus =
  | { kind: 'ok' }
  | { kind: 'reminder'; slot: Slot }
  | { kind: 'expired'; slot: Slot };

const HOUR_MS = 3_600_000;

/** Prüft, ob der Spieler am Zug erinnert werden soll oder die Partie verfallen ist. */
export function checkInactivity(state: GameState, now: number): InactivityStatus {
  const actor = currentActor(state);
  if (!actor) return { kind: 'ok' };
  const idleMs = now - state.lastActivityAt;
  if (idleMs >= GAME_CONFIG.forfeitAfterHours * HOUR_MS) return { kind: 'expired', slot: actor.slot };
  if (!state.reminderSent && idleMs >= GAME_CONFIG.reminderAfterHours * HOUR_MS) {
    return { kind: 'reminder', slot: actor.slot };
  }
  return { kind: 'ok' };
}

export function markReminderSent(state: GameState): GameState {
  return { ...state, reminderSent: true };
}

/** Wendet den Verfall an: wer am Zug ist und zu lange wartet, verliert. */
export function applyExpiry(state: GameState, now: number): GameState {
  const status = checkInactivity(state, now);
  return status.kind === 'expired' ? forfeit(state, status.slot, now) : state;
}

/** Zählt die Partie für Elo? Nur Zufallsgegner. */
export function countsForElo(state: GameState): boolean {
  return state.mode === 'random';
}

/** Ergebnis aus Sicht von Slot 0: 1, 0.5 oder 0. `null`, solange die Partie läuft. */
export function scoreForSlot0(state: GameState): 0 | 0.5 | 1 | null {
  if (state.status === 'active' || state.winner === null) return null;
  if (state.winner === 'draw') return 0.5;
  return state.winner === 0 ? 1 : 0;
}

// ---------------------------------------------------------------------------
// Sicht für einen Spieler (nichts leaken, was er noch nicht wissen darf)
// ---------------------------------------------------------------------------

export interface PlayerRoundView {
  chooser: Slot;
  categoryChoices: string[];
  categoryId: string | null;
  questionIds: string[];
  /** Eigene Antworten inklusive der richtigen Antwort der bereits beantworteten Fragen. */
  myAnswers: (AnswerRecord & { correctIndex: number })[];
  /** Antworten des Gegners, erst sichtbar, wenn man die Runde selbst beendet hat. */
  opponentAnswers: AnswerRecord[] | null;
}

export interface PlayerView {
  id: string;
  status: GameStatus;
  mode: GameMode;
  mySlot: Slot;
  winner: Winner;
  scores: [number, number];
  rounds: PlayerRoundView[];
  turn: Actor | null;
}

export function toPlayerView(state: GameState, slot: Slot): PlayerView {
  const rounds = state.rounds.map((round): PlayerRoundView => {
    const mine = round.answers[slot];
    const myDone = mine.length === GAME_CONFIG.questionsPerRound;
    return {
      chooser: round.chooser,
      categoryChoices: [...round.categoryChoices],
      categoryId: round.categoryId,
      questionIds: round.questions.map((q) => q.id),
      myAnswers: mine.map((a, i) => ({ ...a, correctIndex: round.questions[i]!.correctIndex })),
      opponentAnswers: myDone ? round.answers[other(slot)].map((a) => ({ ...a })) : null,
    };
  });
  // Punktestand nur aus sichtbaren Antworten, damit er nichts vorab verrät.
  const visible: [number, number] = [0, 0];
  for (const r of rounds) {
    visible[slot] += r.myAnswers.filter((a) => a.correct).length;
    if (r.opponentAnswers) visible[other(slot)] += r.opponentAnswers.filter((a) => a.correct).length;
  }
  return {
    id: state.id,
    status: state.status,
    mode: state.mode,
    mySlot: slot,
    winner: state.winner,
    scores: visible,
    rounds,
    turn: currentActor(state),
  };
}
