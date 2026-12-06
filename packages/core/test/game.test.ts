import { describe, expect, it } from 'vitest';
import {
  GAME_CONFIG,
  GameRuleError,
  answerQuestion,
  applyExpiry,
  checkInactivity,
  chooseCategory,
  countsForElo,
  createGame,
  currentActor,
  forfeit,
  markReminderSent,
  scoreForSlot0,
  scores,
  toPlayerView,
  type GameState,
  type PoolQuestion,
  type Slot,
} from '../src';

const HOUR = 3_600_000;
const CATS = ['geo', 'history', 'science', 'sport', 'art', 'music'];

let counter = 0;
function questionsFor(categoryId: string, correctIndex = 1): PoolQuestion[] {
  return Array.from({ length: GAME_CONFIG.questionsPerRound }, () => ({
    id: `q${++counter}`,
    categoryId,
    correctIndex,
  }));
}

function newGame(overrides: { starter?: Slot; mode?: 'friend' | 'random' } = {}): GameState {
  const choices = Array.from({ length: GAME_CONFIG.rounds }, (_, i) => [
    CATS[i % 6]!,
    CATS[(i + 1) % 6]!,
    CATS[(i + 2) % 6]!,
  ]);
  return createGame({
    id: 'g1',
    players: ['alice', 'bob'],
    mode: overrides.mode ?? 'friend',
    starter: overrides.starter ?? 0,
    categoryChoices: choices,
    now: 0,
  });
}

/** Spielt eine Runde: Chooser wählt, beide beantworten alle Fragen. */
function playRound(state: GameState, correctFor: [boolean, boolean], now = 1): GameState {
  let s = state;
  const actor = currentActor(s)!;
  expect(actor.action).toBe('choose_category');
  const round = s.rounds[actor.roundIndex]!;
  s = chooseCategory(s, actor.slot, round.categoryChoices[0]!, questionsFor(round.categoryChoices[0]!), now);
  for (let i = 0; i < GAME_CONFIG.questionsPerRound * 2; i++) {
    const a = currentActor(s)!;
    const wantCorrect = correctFor[a.slot];
    ({ state: s } = answerQuestion(s, a.slot, { choice: wantCorrect ? 1 : 0, elapsedMs: 1000 }, now));
  }
  return s;
}

describe('createGame', () => {
  it('lässt die Spieler beim Kategoriewählen abwechseln', () => {
    const g = newGame({ starter: 1 });
    expect(g.rounds.map((r) => r.chooser)).toEqual([1, 0, 1, 0, 1, 0]);
  });

  it('lehnt eine Partie gegen sich selbst ab', () => {
    expect(() =>
      createGame({ id: 'x', players: ['a', 'a'], mode: 'friend', starter: 0, categoryChoices: [], now: 0 }),
    ).toThrow(GameRuleError);
  });

  it('verlangt sechs Angebote mit je drei verschiedenen Kategorien', () => {
    const base = { id: 'x', players: ['a', 'b'] as [string, string], mode: 'friend' as const, starter: 0 as Slot, now: 0 };
    expect(() => createGame({ ...base, categoryChoices: [['a', 'b', 'c']] })).toThrow(GameRuleError);
    const dup = Array.from({ length: 6 }, () => ['a', 'a', 'b']);
    expect(() => createGame({ ...base, categoryChoices: dup })).toThrow(GameRuleError);
  });
});

describe('Spielablauf', () => {
  it('beginnt mit der Kategorie-Wahl des Starters', () => {
    expect(currentActor(newGame())).toEqual({ slot: 0, action: 'choose_category', roundIndex: 0 });
  });

  it('lässt nach der Wahl zuerst den Chooser alle drei Fragen spielen, dann den Gegner', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    const order: Slot[] = [];
    for (let i = 0; i < 6; i++) {
      const a = currentActor(g)!;
      order.push(a.slot);
      ({ state: g } = answerQuestion(g, a.slot, { choice: 1, elapsedMs: 100 }, 2));
    }
    expect(order).toEqual([0, 0, 0, 1, 1, 1]);
    // Die nächste Runde wählt der Gegner, der zuletzt gespielt hat.
    expect(currentActor(g)).toEqual({ slot: 1, action: 'choose_category', roundIndex: 1 });
  });

  it('beendet die Partie nach sechs Runden und ermittelt den Sieger', () => {
    let g = newGame();
    for (let r = 0; r < GAME_CONFIG.rounds; r++) g = playRound(g, [true, false]);
    expect(g.status).toBe('finished');
    expect(scores(g)).toEqual([18, 0]);
    expect(g.winner).toBe(0);
    expect(currentActor(g)).toBeNull();
  });

  it('wertet Gleichstand als Remis', () => {
    let g = newGame();
    for (let r = 0; r < GAME_CONFIG.rounds; r++) g = playRound(g, [true, true]);
    expect(g.winner).toBe('draw');
    expect(scoreForSlot0(g)).toBe(0.5);
  });

  it('meldet richtige/falsche Antwort samt richtigem Index zurück', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo', 2), 1);
    const right = answerQuestion(g, 0, { choice: 2, elapsedMs: 500 }, 2);
    expect(right.result).toEqual({ correct: true, timedOut: false, correctIndex: 2 });
    const wrong = answerQuestion(g, 0, { choice: 3, elapsedMs: 500 }, 2);
    expect(wrong.result).toEqual({ correct: false, timedOut: false, correctIndex: 2 });
  });
});

describe('Regelverstöße', () => {
  it('verbietet Züge außer der Reihe', () => {
    const g = newGame();
    expect(() => chooseCategory(g, 1, 'geo', questionsFor('geo'), 1)).toThrow('nicht am Zug');
  });

  it('verbietet Antworten vor der Kategorie-Wahl', () => {
    const g = newGame();
    expect(() => answerQuestion(g, 0, { choice: 0, elapsedMs: 1 }, 1)).toThrow('Zuerst muss eine Kategorie');
  });

  it('verbietet eine Kategorie, die nicht angeboten wurde', () => {
    const g = newGame();
    expect(() => chooseCategory(g, 0, 'music', questionsFor('music'), 1)).toThrow('nicht zur Wahl');
  });

  it('verbietet Fragen aus der falschen Kategorie oder in falscher Anzahl', () => {
    const g = newGame();
    expect(() => chooseCategory(g, 0, 'geo', questionsFor('history'), 1)).toThrow('Kategorie');
    expect(() => chooseCategory(g, 0, 'geo', questionsFor('geo').slice(0, 2), 1)).toThrow('Fragen');
  });

  it('verbietet doppelte Fragen innerhalb einer Partie', () => {
    let g = newGame();
    const first = questionsFor('geo');
    g = chooseCategory(g, 0, 'geo', first, 1);
    for (let i = 0; i < 6; i++) {
      const a = currentActor(g)!;
      ({ state: g } = answerQuestion(g, a.slot, { choice: 1, elapsedMs: 1 }, 2));
    }
    // Runde 2 (Chooser 1) darf keine Frage aus Runde 1 wiederverwenden.
    const reused = [first[0]!, ...questionsFor('history').slice(0, 2)].map((q, i) =>
      i === 0 ? { ...q, categoryId: 'history' } : q,
    );
    expect(() => chooseCategory(g, 1, 'history', reused, 3)).toThrow('bereits verwendet');
  });

  it('weist ungültige Antworten und Zeiten zurück', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    expect(() => answerQuestion(g, 0, { choice: 4, elapsedMs: 1 }, 2)).toThrow('Ungültige Antwort');
    expect(() => answerQuestion(g, 0, { choice: 1.5, elapsedMs: 1 }, 2)).toThrow('Ungültige Antwort');
    expect(() => answerQuestion(g, 0, { choice: 1, elapsedMs: -5 }, 2)).toThrow('Zeitangabe');
    expect(() => answerQuestion(g, 0, { choice: 1, elapsedMs: NaN }, 2)).toThrow('Zeitangabe');
  });

  it('verändert den Eingabezustand nicht (unveränderlich)', () => {
    const g = newGame();
    const snapshot = JSON.parse(JSON.stringify(g));
    chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    expect(g).toEqual(snapshot);
  });

  it('erlaubt nach Spielende keine Züge mehr', () => {
    let g = newGame();
    for (let r = 0; r < GAME_CONFIG.rounds; r++) g = playRound(g, [true, true]);
    expect(() => answerQuestion(g, 0, { choice: 1, elapsedMs: 1 }, 9)).toThrow('beendet');
    expect(() => forfeit(g, 0, 9)).toThrow('beendet');
  });
});

describe('Zeitlimit', () => {
  it('zählt Zeitablauf (keine Antwort) als falsch', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    const { result, state } = answerQuestion(g, 0, { choice: null, elapsedMs: 20_000 }, 2);
    expect(result.correct).toBe(false);
    expect(result.timedOut).toBe(true);
    expect(state.rounds[0]!.answers[0][0]!.choice).toBeNull();
  });

  it('zählt eine richtige Antwort nach Ablauf von Limit plus Toleranz als falsch', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    const limit = GAME_CONFIG.secondsPerQuestion * 1000 + GAME_CONFIG.graceMs;
    expect(answerQuestion(g, 0, { choice: 1, elapsedMs: limit }, 2).result.correct).toBe(true);
    expect(answerQuestion(g, 0, { choice: 1, elapsedMs: limit + 1 }, 2).result.correct).toBe(false);
  });
});

describe('Inaktivität', () => {
  it('erinnert nach 24 Stunden genau einmal', () => {
    const g = newGame();
    expect(checkInactivity(g, 23 * HOUR)).toEqual({ kind: 'ok' });
    expect(checkInactivity(g, 24 * HOUR)).toEqual({ kind: 'reminder', slot: 0 });
    expect(checkInactivity(markReminderSent(g), 30 * HOUR)).toEqual({ kind: 'ok' });
  });

  it('lässt die Partie nach 72 Stunden zugunsten des Wartenden verfallen', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 0);
    // Slot 0 spielt seine drei Fragen, dann ist Slot 1 am Zug und lässt die Zeit verstreichen.
    for (let i = 0; i < 3; i++) ({ state: g } = answerQuestion(g, 0, { choice: 1, elapsedMs: 1 }, 10 * HOUR));
    expect(checkInactivity(g, 10 * HOUR + 71 * HOUR).kind).not.toBe('expired');
    const expired = applyExpiry(g, 10 * HOUR + 72 * HOUR);
    expect(expired.status).toBe('forfeited');
    expect(expired.forfeitedBy).toBe(1);
    expect(expired.winner).toBe(0);
  });

  it('setzt Uhr und Erinnerungsmarke bei jeder Aktion zurück', () => {
    let g = newGame();
    g = markReminderSent(g);
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 5 * HOUR);
    expect(g.reminderSent).toBe(false);
    expect(g.lastActivityAt).toBe(5 * HOUR);
  });

  it('meldet bei beendeter Partie keine Inaktivität', () => {
    const g = forfeit(newGame(), 0, 1);
    expect(checkInactivity(g, 1000 * HOUR)).toEqual({ kind: 'ok' });
  });
});

describe('Aufgabe und Elo-Wertung', () => {
  it('lässt den aufgebenden Spieler verlieren', () => {
    const g = forfeit(newGame(), 0, 1);
    expect(g.winner).toBe(1);
    expect(scoreForSlot0(g)).toBe(0);
  });

  it('liefert keine Wertung, solange die Partie läuft', () => {
    expect(scoreForSlot0(newGame())).toBeNull();
  });

  it('zählt nur Zufallsgegner-Partien für Elo', () => {
    expect(countsForElo(newGame({ mode: 'random' }))).toBe(true);
    expect(countsForElo(newGame({ mode: 'friend' }))).toBe(false);
  });
});

describe('Spieleransicht', () => {
  it('verrät die richtige Antwort erst nach dem Beantworten', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo', 3), 1);
    let view = toPlayerView(g, 0);
    expect(view.rounds[0]!.myAnswers).toEqual([]);
    expect(JSON.stringify(view)).not.toContain('correctIndex');

    ({ state: g } = answerQuestion(g, 0, { choice: 0, elapsedMs: 10 }, 2));
    view = toPlayerView(g, 0);
    expect(view.rounds[0]!.myAnswers).toHaveLength(1);
    expect(view.rounds[0]!.myAnswers[0]!.correctIndex).toBe(3);
  });

  it('zeigt die Antworten des Gegners erst nach der eigenen Runde', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    for (let i = 0; i < 3; i++) ({ state: g } = answerQuestion(g, 0, { choice: 1, elapsedMs: 1 }, 2));
    // Slot 1 hat noch nicht gespielt: Slot 0 sieht noch nichts vom Gegner.
    // Slot 0 hat seine Runde beendet und sieht daher (leere) Gegner-Antworten.
    expect(toPlayerView(g, 1).rounds[0]!.opponentAnswers).toBeNull();
    expect(toPlayerView(g, 0).rounds[0]!.opponentAnswers).toEqual([]);

    for (let i = 0; i < 3; i++) ({ state: g } = answerQuestion(g, 1, { choice: 1, elapsedMs: 1 }, 3));
    expect(toPlayerView(g, 1).rounds[0]!.opponentAnswers).toHaveLength(3);
  });

  it('zeigt einen Punktestand nur aus sichtbaren Antworten', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    for (let i = 0; i < 3; i++) ({ state: g } = answerQuestion(g, 0, { choice: 1, elapsedMs: 1 }, 2));
    expect(toPlayerView(g, 1).scores).toEqual([0, 0]);
    expect(toPlayerView(g, 0).scores).toEqual([3, 0]);
  });
});
