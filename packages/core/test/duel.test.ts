import { describe, expect, it } from 'vitest';
import {
  GAME_CONFIG,
  answerQuestion,
  applyExpiry,
  chooseCategory,
  createGame,
  currentActor,
  forfeit,
  progressBetween,
  scores,
  startQuestion,
  toPlayerView,
  type AnswerExtra,
  type DuelKind,
  type GameState,
  type PoolQuestion,
  type Slot,
} from '../src';

const CATS = ['geo', 'history', 'science', 'sport', 'art', 'music'];
const TARGET = 2962;

let counter = 0;
const duelQuestions = (categoryId: string, duel: DuelKind): PoolQuestion[] =>
  Array.from({ length: GAME_CONFIG.questionsPerRound }, () => ({
    id: `q${++counter}`,
    categoryId,
    correctIndex: 1,
    duel,
    ...(duel === 'estimate' ? { target: TARGET } : {}),
  }));

/** Partie, in der Spieler 0 die erste Runde mit Duellfragen beginnt. */
function duelGame(duel: DuelKind): GameState {
  const choices = Array.from({ length: GAME_CONFIG.rounds }, (_, i) => [CATS[i % 6]!, CATS[(i + 1) % 6]!, CATS[(i + 2) % 6]!]);
  const game = createGame({ id: 'g1', players: ['alice', 'bob'], mode: 'friend', starter: 0, categoryChoices: choices, now: 0 });
  return chooseCategory(game, 0, 'geo', duelQuestions('geo', duel), 0);
}

/** Startet die offene Frage zu 0 und beantwortet sie nach `serverMs`. */
function reply(state: GameState, slot: Slot, choice: number | null, extra: AnswerExtra = {}, serverMs = 5000) {
  return answerQuestion(startQuestion(state, slot, 0), slot, choice, serverMs, extra);
}

/** Alle Fragen der Runde für den Spieler am Zug, je mit demselben Schätzwert; `undefined` = Zeitablauf. */
function estimateRound(state: GameState, slot: Slot, values: (number | undefined)[]): GameState {
  let s = state;
  for (const value of values) s = reply(s, slot, null, { estimate: value }).state;
  return s;
}

const myPoints = (state: GameState, slot: Slot) => toPlayerView(state, slot).rounds[0]!.myAnswers.map((a) => a.point);

describe('Schätzfrage', () => {
  it('lässt den Punkt nach der ersten Antwort offen und gibt ihn mit der zweiten dem, der näher dran ist', () => {
    let s = estimateRound(duelGame('estimate'), 0, [2900, 3200, 2000]);
    expect(myPoints(s, 0)).toEqual([null, null, null]);
    expect(scores(s)).toEqual([0, 0]);

    s = estimateRound(s, 1, [3200, 2900, 2001]);
    expect(myPoints(s, 0)).toEqual([true, false, false]);
    expect(myPoints(s, 1)).toEqual([false, true, true]);
    expect(scores(s)).toEqual([1, 2]);
  });
});

describe('Schätzfrage: Gleichstand, Zeitablauf, Eingaben', () => {
  it('gibt bei gleichem Abstand beiden einen Punkt, auch bei Kommazahlen', () => {
    let s = estimateRound(duelGame('estimate'), 0, [2900, 2962, 3000]);
    s = estimateRound(s, 1, [3024, 2962, 3000]);
    expect(myPoints(s, 0)).toEqual([true, true, true]);
    expect(myPoints(s, 1)).toEqual([true, true, true]);

    const decimal = duelGame('estimate');
    decimal.rounds[0]!.questions[0]!.target = 8.8;
    let d = estimateRound(decimal, 0, [8.7, 1, 1]);
    d = estimateRound(d, 1, [8.9, 1, 1]);
    expect([myPoints(d, 0)[0], myPoints(d, 1)[0]]).toEqual([true, true]);
  });

  it('lässt eine abgegebene Antwort gegen einen Zeitablauf gewinnen; wer abläuft, wartet auf nichts', () => {
    let s = estimateRound(duelGame('estimate'), 0, [undefined, 100, undefined]);
    expect(myPoints(s, 0)).toEqual([false, null, false]);

    s = estimateRound(s, 1, [99999, undefined, undefined]);
    expect(myPoints(s, 0)).toEqual([false, true, false]);
    expect(myPoints(s, 1)).toEqual([true, false, false]);
  });

  it('zählt eine zu späte Antwort als Zeitablauf und merkt sich den Wert nicht', () => {
    const { state, result } = reply(duelGame('estimate'), 0, null, { estimate: TARGET }, 60_000);
    expect(result.timedOut).toBe(true);
    expect(state.rounds[0]!.answers[0][0]).toMatchObject({ estimate: null, choice: null, correct: false });
  });

  it.each([
    ['eine Position', 1, {}],
    ['keine Zahl', null, { estimate: Number.NaN }],
    ['eine unendliche Zahl', null, { estimate: Number.POSITIVE_INFINITY }],
  ])('lehnt %s als Antwort ab', (_name, choice, extra) => {
    expect(() => reply(duelGame('estimate'), 0, choice, extra)).toThrow('Ungültige Antwort');
  });

  it('lehnt einen Schätzwert bei einer Zoomfrage ab', () => {
    expect(() => reply(duelGame('zoom'), 0, null, { estimate: 5 })).toThrow('Ungültige Antwort');
  });

  it('verrät den Wert des ersten Spielers und die Lösung erst mit der eigenen Antwort', () => {
    let s = estimateRound(duelGame('estimate'), 0, [2900, 3200, 2000]);
    const before = toPlayerView(s, 1);
    expect(before.rounds[0]).toMatchObject({ duel: 'estimate', myAnswers: [], opponentAnswers: null });
    expect(before.scores).toEqual([0, 0]);
    expect(JSON.stringify(before)).not.toMatch(/2900|2962/);

    s = estimateRound(s, 1, [3200]);
    const after = toPlayerView(s, 1);
    expect(after.rounds[0]!.myAnswers[0]).toMatchObject({ estimate: 3200, target: TARGET, point: false });
    expect(after.rounds[0]!.opponentAnswers).toMatchObject([{ estimate: 2900, point: true }]);
    expect(after.scores).toEqual([1, 0]);
  });
});

/** Beantwortet die Zoomfragen des Spielers am Zug; je Eintrag Antwortzeit in ms, `'wrong'` oder `'timeout'`. */
function zoomRound(state: GameState, slot: Slot, answers: (number | 'wrong' | 'timeout')[]): GameState {
  let s = state;
  for (const a of answers) {
    if (a === 'timeout') s = reply(s, slot, null).state;
    else if (a === 'wrong') s = reply(s, slot, 0).state;
    else s = reply(s, slot, 1, { clientMs: a }, a).state;
  }
  return s;
}

describe('Zoomfrage', () => {
  it('gibt den Punkt der schnelleren richtigen Antwort', () => {
    let s = zoomRound(duelGame('zoom'), 0, [3000, 8000, 'wrong']);
    // Richtig ist noch offen, falsch kann nichts mehr werden.
    expect(myPoints(s, 0)).toEqual([null, null, false]);

    s = zoomRound(s, 1, [9000, 4000, 15_000]);
    expect(myPoints(s, 0)).toEqual([true, false, false]);
    expect(myPoints(s, 1)).toEqual([false, true, true]);
  });

  it('gibt bei weniger als 0,5 s Unterschied beiden einen Punkt, ab 0,5 s nur dem schnelleren', () => {
    let s = zoomRound(duelGame('zoom'), 0, [3000, 3000, 'wrong']);
    s = zoomRound(s, 1, [3499, 3500, 'timeout']);
    expect(myPoints(s, 0)).toEqual([true, true, false]);
    expect(myPoints(s, 1)).toEqual([true, false, false]);
  });

  it.each([
    ['die Zeit des Clients, wenn sie unter der des Servers liegt', 4000, 5000, 4000],
    ['die Zeit des Clients genau 2 s unter der des Servers', 3000, 5000, 3000],
    ['die eigene Messung, wenn die Zeit des Clients mehr als 2 s darunter liegt', 2999, 5000, 5000],
    ['die eigene Messung, wenn die Zeit des Clients darüber liegt', 5001, 5000, 5000],
    ['die eigene Messung bei einer negativen Zeit', -1, 1000, 1000],
    ['die eigene Messung ohne Zeit des Clients', undefined, 5000, 5000],
  ])('wertet %s', (_name, clientMs, serverMs, counted) => {
    const { state } = reply(duelGame('zoom'), 0, 1, { clientMs }, serverMs);
    expect(state.rounds[0]!.answers[0][0]!.elapsedMs).toBe(counted);
  });

  it('nimmt für den Zeitablauf die Messung des Servers', () => {
    const { result } = reply(duelGame('zoom'), 0, 1, { clientMs: 1000 }, 60_000);
    expect(result).toMatchObject({ timedOut: true, correct: false });
  });

  it('übernimmt die Zeit des Clients bei anderen Fragen nicht', () => {
    let s = createGame({ id: 'g', players: ['a', 'b'], mode: 'friend', starter: 0, categoryChoices: Array(GAME_CONFIG.rounds).fill(['geo', 'art', 'sport']), now: 0 });
    s = chooseCategory(s, 0, 'geo', [1, 2, 3].map((n) => ({ id: `t${n}`, categoryId: 'geo', correctIndex: 1 })), 0);
    expect(reply(s, 0, 1, { clientMs: 4000 }).state.rounds[0]!.answers[0][0]!.elapsedMs).toBe(5000);
  });
});

describe('Verfall und Aufgabe', () => {
  it.each([
    ['der Aufgabe des Gegners', (s: GameState) => forfeit(s, 1, 10)],
    ['der eigenen Aufgabe', (s: GameState) => forfeit(s, 0, 10)],
    ['dem Verfall', (s: GameState) => applyExpiry(s, 100 * 3_600_000)],
  ])('gibt offene Punkte nach %s dem, der geantwortet hat', (_name, end) => {
    // Erste Runde gemeinsam gespielt, damit die Partie verfallen kann statt abgebrochen zu werden.
    let s = estimateRound(duelGame('estimate'), 0, [1, 2, 3]);
    s = estimateRound(s, 1, [1, 2, 3]);
    s = chooseCategory(s, 1, 'history', duelQuestions('history', 'estimate'), 0);
    s = estimateRound(s, 1, [10, undefined]);
    expect(end(s).rounds).toEqual(s.rounds);
    expect(toPlayerView(s, 1).rounds[1]!.myAnswers.map((a) => a.point)).toEqual([null, false]);

    const over = end(s);
    expect(toPlayerView(over, 1).rounds[1]!.myAnswers.map((a) => a.point)).toEqual([true, false]);
  });

  it('gibt nach dem Ende bei Zoom nur der richtigen Antwort den Punkt', () => {
    const over = forfeit(zoomRound(duelGame('zoom'), 0, [3000, 'wrong']), 1, 10);
    expect(myPoints(over, 0)).toEqual([true, false]);
    expect(scores(over)).toEqual([1, 0]);
  });
});

describe('Partie aus Duellfragen', () => {
  it('entscheidet den Sieg nach Punkten, nicht nach Antworten', () => {
    let s = duelGame('estimate');
    for (let guard = 0; guard < 200 && s.status === 'active'; guard++) {
      const actor = currentActor(s)!;
      if (actor.action === 'choose_category') {
        const category = s.rounds[actor.roundIndex]!.categoryChoices[0]!;
        s = chooseCategory(s, actor.slot, category, duelQuestions(category, 'estimate'), 0);
      } else {
        // Spieler 1 liegt immer näher dran.
        s = reply(s, actor.slot, null, { estimate: actor.slot === 1 ? TARGET : 0 }).state;
      }
    }
    expect(scores(s)).toEqual([0, GAME_CONFIG.rounds * GAME_CONFIG.questionsPerRound]);
    expect(s.winner).toBe(1);
  });
});

describe('Protokoll eines Zugs', () => {
  it('meldet den Punkt der neuen Antwort und die offenen Punkte, die der Zug entschieden hat', () => {
    const first = estimateRound(duelGame('estimate'), 0, [2900]);
    expect(progressBetween(duelGame('estimate'), first).answers).toMatchObject([{ slot: 0, point: null }]);

    const second = estimateRound(estimateRound(first, 0, [1, 1]), 1, [5000]);
    const before = estimateRound(first, 0, [1, 1]);
    const progress = progressBetween(before, second);
    expect(progress.answers).toMatchObject([{ slot: 1, questionIndex: 0, point: false }]);
    expect(progress.decided).toEqual([{ roundIndex: 0, questionIndex: 0, slot: 0, point: true }]);
  });

  it('meldet bei Aufgabe die offenen Punkte als entschieden', () => {
    const open = estimateRound(duelGame('estimate'), 0, [2900, undefined]);
    expect(progressBetween(open, forfeit(open, 1, 10))).toEqual({
      answers: [],
      picks: [],
      decided: [{ roundIndex: 0, questionIndex: 0, slot: 0, point: true }],
    });
  });
});
