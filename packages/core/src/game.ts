import { GAME_CONFIG } from './config';
import { acceptedZoomMs, pointFor, type DuelKind, type Point } from './duel';
import { ORDERINGS } from './ordering';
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
  /** Nur bei Schätzfragen: der gewählte Wert, `null` bei Zeitablauf. `choice` ist dort immer `null`. */
  estimate?: number | null;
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
  /** Die letzte Warnung vor dem Verfall ist raus; fehlt in älteren gespeicherten Partien. */
  lastCallSent?: boolean;
  winner: Winner;
  forfeitedBy: Slot | null;
  /**
   * Seit wann die offene Frage des Spielers am Zug läuft (ms); `null`, solange er sie nicht
   * gestartet hat. Jeder andere Zug setzt die Uhr zurück.
   */
  questionStartedAt: number | null;
}

export type Actor =
  | { slot: Slot; action: 'choose_category'; roundIndex: number }
  | { slot: Slot; action: 'answer'; roundIndex: number; questionIndex: number };

/** Alle Meldungen, mit denen die Spielregeln einen Zug ablehnen (der Server übersetzt sie). */
export const GAME_RULE_MESSAGES = [
  'Ein Spieler kann nicht gegen sich selbst spielen',
  'Falsche Zahl an Kategorie-Angeboten',
  'Jede Runde braucht verschiedene Kategorien in richtiger Zahl',
  'Spieler gehört nicht zu dieser Partie',
  'Die Partie ist bereits beendet',
  'Es ist kein Zug mehr offen',
  'Du bist nicht am Zug',
  'Du musst gerade keine Kategorie wählen',
  'Zuerst muss eine Kategorie gewählt werden',
  'Diese Kategorie steht in dieser Runde nicht zur Wahl',
  'Falsche Zahl an Fragen',
  'Frage passt nicht zur Kategorie',
  'Frage wurde in dieser Partie bereits verwendet',
  'Ungültiger Index der richtigen Antwort',
  'Fragen innerhalb einer Runde müssen verschieden sein',
  'Die Frage wurde noch nicht gestartet',
  'Ungültige Antwort',
] as const;

export type GameRuleMessage = (typeof GAME_RULE_MESSAGES)[number];

/**
 * Ein Zug verstößt gegen die Regeln (`rule_violation`) oder passt nicht zum Stand der Partie
 * (`invalid_state`, etwa eine Antwort ohne offene Frage).
 */
export class GameRuleError extends Error {
  constructor(
    public readonly rule: GameRuleMessage,
    public readonly kind: 'rule_violation' | 'invalid_state' = 'rule_violation',
  ) {
    super(rule);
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
    throw new GameRuleError('Falsche Zahl an Kategorie-Angeboten');
  }
  for (const choices of input.categoryChoices) {
    if (choices.length !== GAME_CONFIG.categoryChoices || new Set(choices).size !== choices.length) {
      throw new GameRuleError('Jede Runde braucht verschiedene Kategorien in richtiger Zahl');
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
    questionStartedAt: null,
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

/** Der Punkt für die Antwort des Spielers auf diese Frage; sie muss gegeben sein. */
export function answerPoint(state: GameState, roundIndex: number, questionIndex: number, slot: Slot): Point {
  const round = state.rounds[roundIndex]!;
  return pointFor(
    round.questions[questionIndex]!,
    round.answers[slot][questionIndex]!,
    round.answers[other(slot)][questionIndex],
    state.status !== 'active',
  );
}

/** Die entschiedenen Punkte; offene zählen noch nicht. */
export function scores(state: GameState): [number, number] {
  const total = (slot: Slot) =>
    state.rounds.reduce((sum, r, ri) => sum + r.answers[slot].filter((_, qi) => answerPoint(state, ri, qi, slot) === true).length, 0);
  return [total(0), total(1)];
}

/** Ein Antwort-Zug, der nicht passt, ist ein Zustandsfehler (keine offene Frage), keine Regelverletzung. */
function assertActor(state: GameState, slot: Slot, action: Actor['action']): Actor {
  const kind = action === 'answer' ? 'invalid_state' : 'rule_violation';
  if (state.status !== 'active') throw new GameRuleError('Die Partie ist bereits beendet', 'invalid_state');
  const actor = currentActor(state);
  if (!actor) throw new GameRuleError('Es ist kein Zug mehr offen', 'invalid_state');
  if (actor.slot !== slot) throw new GameRuleError('Du bist nicht am Zug', kind);
  if (actor.action !== action) {
    throw new GameRuleError(
      action === 'choose_category' ? 'Du musst gerade keine Kategorie wählen' : 'Zuerst muss eine Kategorie gewählt werden',
      kind,
    );
  }
  return actor;
}

/**
 * Prüft, ob der Spieler jetzt diese Kategorie wählen darf, ohne schon Fragen zu brauchen.
 * Der Server ruft das vor dem Laden des Fragenpools auf.
 */
export function checkCategoryChoice(state: GameState, slot: Slot, categoryId: string): void {
  const actor = assertActor(state, slot, 'choose_category');
  if (!state.rounds[actor.roundIndex]!.categoryChoices.includes(categoryId)) {
    throw new GameRuleError('Diese Kategorie steht in dieser Runde nicht zur Wahl');
  }
}

/**
 * Eine gespielte Kategorie kommt in der Partie nicht noch einmal: In den Angeboten der späteren Runden
 * tritt an ihre Stelle eine noch nicht gespielte. Ersatz kommt aus den Kategorien, die die Partie ohnehin
 * anbietet (beim Start ausgewürfelt), bevorzugt eine, die in den späteren Runden am seltensten steht.
 * Reicht der Vorrat nicht (sehr wenige Kategorien), bleibt das Angebot, wie es ist.
 */
function replacePlayedOffers(rounds: RoundState[]): void {
  const played = new Set(rounds.flatMap((r) => (r.categoryId === null ? [] : [r.categoryId])));
  const pool = [...new Set(rounds.flatMap((r) => r.categoryChoices))];
  const open = rounds.filter((r) => r.categoryId === null);
  const count = (id: string) => open.reduce((n, r) => n + (r.categoryChoices.includes(id) ? 1 : 0), 0);
  for (const round of open) {
    const offer = round.categoryChoices;
    offer.forEach((id, i) => {
      if (!played.has(id)) return;
      const spare = pool.filter((c) => !played.has(c) && !offer.includes(c)).sort((a, b) => count(a) - count(b))[0];
      if (spare) offer[i] = spare;
    });
  }
}

/** Der Spieler am Zug wählt eine der angebotenen Kategorien; der Server liefert die Fragen. */
export function chooseCategory(
  state: GameState,
  slot: Slot,
  categoryId: string,
  questions: readonly PoolQuestion[],
  now: number,
): GameState {
  checkCategoryChoice(state, slot, categoryId);
  const actor = currentActor(state)!;
  if (questions.length !== GAME_CONFIG.questionsPerRound) {
    throw new GameRuleError('Falsche Zahl an Fragen');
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
  replacePlayedOffers(next.rounds);
  next.lastActivityAt = now;
  next.reminderSent = false;
  next.lastCallSent = false;
  next.questionStartedAt = null;
  return next;
}

/** Die Frage, die der Spieler gerade beantworten muss. */
export function openQuestion(state: GameState, slot: Slot): { roundIndex: number; questionIndex: number; question: PoolQuestion } {
  const actor = assertActor(state, slot, 'answer');
  if (actor.action !== 'answer') throw new GameRuleError('Zuerst muss eine Kategorie gewählt werden', 'invalid_state');
  const question = state.rounds[actor.roundIndex]!.questions[actor.questionIndex]!;
  return { roundIndex: actor.roundIndex, questionIndex: actor.questionIndex, question };
}

/**
 * Der Spieler sieht die Frage: Ab jetzt läuft seine Zeit. Ein erneuter Aufruf (Neuladen)
 * lässt die Uhr weiterlaufen, statt sie neu zu starten.
 */
export function startQuestion(state: GameState, slot: Slot, now: number): GameState {
  openQuestion(state, slot);
  if (state.questionStartedAt !== null) return state;
  return { ...clone(state), questionStartedAt: now };
}

/** Verbleibende Anzeigezeit der gestarteten Frage in ms (ohne Netzwerk-Toleranz); `null`, wenn keine läuft. */
export function questionTimeLeft(state: GameState, now: number): number | null {
  if (state.questionStartedAt === null) return null;
  return Math.max(0, GAME_CONFIG.secondsPerQuestion * 1000 - (now - state.questionStartedAt));
}

/** Was eine Antwort außer der gewählten Position mitbringt. */
export interface AnswerExtra {
  /** Schätzfrage: der gewählte Wert; fehlt er, gilt die Antwort als Zeitablauf. */
  estimate?: number;
  /** Zoomfrage: die vom Client gemessene Antwortzeit. */
  clientMs?: number;
}

export interface AnswerResult {
  correct: boolean;
  timedOut: boolean;
  correctIndex: number;
}

/**
 * Beantwortet die gestartete Frage. `choice` ist der gespeicherte Antwort-Index (0..3), bei Reihenfolge-Fragen die
 * Nummer der Folge (0..23), oder `null` ohne Antwort; eine Schätzfrage hat keine Position, ihr Wert steht in `extra`.
 * Die Zeit misst die Partie selbst seit `startQuestion`; nach Limit plus Toleranz zählt die Antwort als falsch.
 */
export function answerQuestion(
  state: GameState,
  slot: Slot,
  choice: number | null,
  now: number,
  extra: AnswerExtra = {},
): { state: GameState; result: AnswerResult } {
  const { roundIndex, questionIndex, question } = openQuestion(state, slot);
  const estimating = question.duel === 'estimate';
  if (state.questionStartedAt === null) throw new GameRuleError('Die Frage wurde noch nicht gestartet', 'invalid_state');
  const choices = question.ordering ? ORDERINGS : GAME_CONFIG.answersPerQuestion;
  const validChoice = choice === null || (!estimating && Number.isInteger(choice) && choice >= 0 && choice < choices);
  const validEstimate = extra.estimate === undefined || (estimating && Number.isFinite(extra.estimate));
  if (!validChoice || !validEstimate) throw new GameRuleError('Ungültige Antwort');
  const elapsedMs = Math.max(0, now - state.questionStartedAt);

  const next = clone(state);
  const round = next.rounds[roundIndex]!;
  const limit = GAME_CONFIG.secondsPerQuestion * 1000 + GAME_CONFIG.graceMs;
  const given = estimating ? extra.estimate !== undefined : choice !== null;
  const timedOut = !given || elapsedMs > limit;
  const correct = !timedOut && !estimating && choice === question.correctIndex;
  const measuredMs = question.duel === 'zoom' ? acceptedZoomMs(elapsedMs, extra.clientMs) : elapsedMs;

  round.answers[slot].push({
    questionId: question.id,
    choice: timedOut ? null : choice,
    correct,
    elapsedMs: Math.min(measuredMs, limit),
    ...(estimating ? { estimate: timedOut ? null : extra.estimate! } : {}),
  });
  next.lastActivityAt = now;
  next.reminderSent = false;
  next.lastCallSent = false;
  next.questionStartedAt = null;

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
  if (state.status !== 'active') throw new GameRuleError('Die Partie ist bereits beendet', 'invalid_state');
  const next = clone(state);
  next.status = 'forfeited';
  next.forfeitedBy = slot;
  next.winner = other(slot);
  next.lastActivityAt = now;
  next.questionStartedAt = null;
  return next;
}

export type InactivityStatus =
  | { kind: 'ok' }
  | { kind: 'reminder'; slot: Slot }
  /** Kurz vor dem Verfall. */
  | { kind: 'last_call'; slot: Slot }
  /** Verfallen: wer am Zug ist, verliert. */
  | { kind: 'expired'; slot: Slot }
  /** Verfallen, bevor beide die erste Runde gespielt hatten: Die Partie wird nicht gewertet. */
  | { kind: 'lapsed'; slot: Slot };

const HOUR_MS = 3_600_000;

/** Prüft, ob der Spieler am Zug erinnert oder gewarnt werden soll oder die Partie verfallen ist (ADR 0003). */
export function checkInactivity(state: GameState, now: number): InactivityStatus {
  const actor = currentActor(state);
  if (!actor) return { kind: 'ok' };
  const idleMs = now - state.lastActivityAt;
  const started = roundComplete(state.rounds[0]!);
  // Auf Fremde, die nie anfangen, wartet man nicht so lange.
  const limitHours = !started && state.mode === 'random' ? GAME_CONFIG.randomStartLapseHours : GAME_CONFIG.forfeitAfterHours;
  if (idleMs >= limitHours * HOUR_MS) {
    return { kind: started ? 'expired' : 'lapsed', slot: actor.slot };
  }
  if (!state.lastCallSent && idleMs >= (limitHours - GAME_CONFIG.lastCallBeforeForfeitHours) * HOUR_MS) {
    return { kind: 'last_call', slot: actor.slot };
  }
  if (!state.reminderSent && idleMs >= GAME_CONFIG.reminderAfterHours * HOUR_MS) {
    return { kind: 'reminder', slot: actor.slot };
  }
  return { kind: 'ok' };
}

export function markReminderSent(state: GameState): GameState {
  return { ...state, reminderSent: true };
}

/** Nach der letzten Warnung käme auch eine noch offene frühere Erinnerung zu spät. */
export function markLastCallSent(state: GameState): GameState {
  return { ...state, reminderSent: true, lastCallSent: true };
}

/**
 * Wendet den Verfall an: wer am Zug ist und zu lange wartet, verliert. Eine Partie ohne gemeinsame erste Runde
 * (`lapsed`) bleibt, wie sie ist; der Server bricht sie ab.
 */
export function applyExpiry(state: GameState, now: number): GameState {
  const status = checkInactivity(state, now);
  return status.kind === 'expired' ? forfeit(state, status.slot, now) : state;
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
  /** Art der Duellfragen dieser Runde, sonst `null`. */
  duel: DuelKind | null;
  /** Eigene Antworten inklusive der richtigen Antwort (bei Schätzfragen `target`) der beantworteten Fragen. */
  myAnswers: (AnswerRecord & { correctIndex: number; point: Point; target?: number })[];
  /** Antworten des Gegners auf die Fragen, die man selbst schon beantwortet hat; `null` vor der eigenen ersten Antwort. */
  opponentAnswers: (AnswerRecord & { point: Point })[] | null;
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
  const rounds = state.rounds.map((round, roundIndex): PlayerRoundView => {
    const mine = round.answers[slot];
    const theirs = other(slot);
    const point = (s: Slot, questionIndex: number) => answerPoint(state, roundIndex, questionIndex, s);
    return {
      chooser: round.chooser,
      categoryChoices: [...round.categoryChoices],
      categoryId: round.categoryId,
      questionIds: round.questions.map((q) => q.id),
      duel: round.questions[0]?.duel ?? null,
      myAnswers: mine.map((a, i) => {
        const { correctIndex, target } = round.questions[i]!;
        return { ...a, correctIndex, point: point(slot, i), ...(target === undefined ? {} : { target }) };
      }),
      opponentAnswers: mine.length > 0 ? round.answers[theirs].slice(0, mine.length).map((a, i) => ({ ...a, point: point(theirs, i) })) : null,
    };
  });
  // Punktestand nur aus sichtbaren Antworten, damit er nichts vorab verrät.
  const visible: [number, number] = [0, 0];
  for (const r of rounds) {
    visible[slot] += r.myAnswers.filter((a) => a.point === true).length;
    if (r.opponentAnswers) visible[other(slot)] += r.opponentAnswers.filter((a) => a.point === true).length;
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
