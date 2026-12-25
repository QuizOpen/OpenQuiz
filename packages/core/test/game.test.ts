import { describe, expect, it } from 'vitest';
import {
  GAME_CONFIG,
  GameRuleError,
  answerQuestion,
  applyExpiry,
  checkInactivity,
  chooseCategory,
  createGame,
  currentActor,
  forfeit,
  markLastCallSent,
  markReminderSent,
  questionTimeLeft,
  scoreForSlot0,
  scores,
  startQuestion,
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

/** Startet die offene Frage `elapsedMs` vor `now` und beantwortet sie zu `now`. */
function answer(state: GameState, slot: Slot, choice: number | null, now: number, elapsedMs = 1) {
  return answerQuestion(startQuestion(state, slot, now - elapsedMs), slot, choice, now);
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
    ({ state: s } = answer(s, a.slot, wantCorrect ? 1 : 0, now, 1000));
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
      ({ state: g } = answer(g, a.slot, 1, 2, 100));
    }
    expect(order).toEqual([0, 0, 0, 1, 1, 1]);
    // Die nächste Runde wählt der Gegner, der zuletzt gespielt hat.
    expect(currentActor(g)).toEqual({ slot: 1, action: 'choose_category', roundIndex: 1 });
  });

  it('bietet eine gespielte Kategorie in späteren Runden nicht mehr an', () => {
    const cats = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];
    // Jede Runde bietet „a“ an, dazu wechselnde andere.
    const offers = Array.from({ length: GAME_CONFIG.rounds }, (_, i) => ['a', cats[1 + 2 * (i % 5)]!, cats[2 + 2 * (i % 5)]!]);
    let g = createGame({ id: 'g', players: ['p0', 'p1'], mode: 'friend', starter: 0, categoryChoices: offers, now: 0 });
    const chosen: string[] = [];
    for (let r = 0; r < GAME_CONFIG.rounds; r++) {
      const actor = currentActor(g)!;
      const offer = g.rounds[r]!.categoryChoices;
      expect(new Set(offer).size).toBe(offer.length);
      for (const c of chosen) expect(offer).not.toContain(c);
      // Immer die erste angebotene nehmen: ohne Ersatz wäre das in jeder Runde „a“.
      chosen.push(offer[0]!);
      g = chooseCategory(g, actor.slot, offer[0]!, questionsFor(offer[0]!), 1);
      for (let i = 0; i < GAME_CONFIG.questionsPerRound * 2; i++) ({ state: g } = answer(g, currentActor(g)!.slot, 1, 2, 100));
    }
    expect(new Set(chosen).size).toBe(GAME_CONFIG.rounds);
    expect(g.status).toBe('finished');
  });

  it('lässt das Angebot stehen, wenn es keine ungespielte Kategorie mehr gibt', () => {
    const offers = Array.from({ length: GAME_CONFIG.rounds }, () => ['a', 'b', 'c']);
    let g = createGame({ id: 'g', players: ['p0', 'p1'], mode: 'friend', starter: 0, categoryChoices: offers, now: 0 });
    g = chooseCategory(g, 0, 'a', questionsFor('a'), 1);
    expect(g.rounds[1]!.categoryChoices).toEqual(['a', 'b', 'c']);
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
    const right = answer(g, 0, 2, 2, 500);
    expect(right.result).toEqual({ correct: true, timedOut: false, correctIndex: 2 });
    const wrong = answer(g, 0, 3, 2, 500);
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
    expect(() => answer(g, 0, 0, 1, 1)).toThrow('Zuerst muss eine Kategorie');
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
      ({ state: g } = answer(g, a.slot, 1, 2, 1));
    }
    // Runde 2 (Chooser 1) darf keine Frage aus Runde 1 wiederverwenden.
    const reused = [first[0]!, ...questionsFor('history').slice(0, 2)].map((q, i) =>
      i === 0 ? { ...q, categoryId: 'history' } : q,
    );
    expect(() => chooseCategory(g, 1, 'history', reused, 3)).toThrow('bereits verwendet');
  });

  it('weist ungültige Antworten zurück', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    expect(() => answer(g, 0, 4, 2)).toThrow('Ungültige Antwort');
    expect(() => answer(g, 0, 1.5, 2)).toThrow('Ungültige Antwort');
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
    expect(() => answer(g, 0, 1, 9, 1)).toThrow('beendet');
    expect(() => forfeit(g, 0, 9)).toThrow('beendet');
  });
});

describe('Zeitlimit', () => {
  it('zählt Zeitablauf (keine Antwort) als falsch', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    const { result, state } = answer(g, 0, null, 2, 20_000);
    expect(result.correct).toBe(false);
    expect(result.timedOut).toBe(true);
    expect(state.rounds[0]!.answers[0][0]!.choice).toBeNull();
  });

  it('zählt eine richtige Antwort nach Ablauf von Limit plus Toleranz als falsch', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    const limit = GAME_CONFIG.secondsPerQuestion * 1000 + GAME_CONFIG.graceMs;
    expect(answer(g, 0, 1, 2, limit).result.correct).toBe(true);
    expect(answer(g, 0, 1, 2, limit + 1).result.correct).toBe(false);
  });

  it('verlangt eine gestartete Frage, bevor geantwortet wird', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    expect(() => answerQuestion(g, 0, 1, 2)).toThrow('noch nicht gestartet');
  });

  it('lässt die Uhr beim erneuten Start weiterlaufen und meldet die Restzeit', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    g = startQuestion(g, 0, 1_000);
    const again = startQuestion(g, 0, 6_000);
    expect(again).toBe(g);
    expect(questionTimeLeft(again, 6_000)).toBe(15_000);
    expect(questionTimeLeft(again, 60_000)).toBe(0);
  });

  it('startet die Uhr nur für den Spieler am Zug', () => {
    let g = newGame();
    expect(() => startQuestion(g, 0, 1)).toThrow('Zuerst muss eine Kategorie');
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    expect(() => startQuestion(g, 1, 1)).toThrow(GameRuleError);
    expect(questionTimeLeft(g, 1)).toBeNull();
  });

  it('setzt die Uhr nach jeder Antwort zurück', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    ({ state: g } = answer(g, 0, 1, 5_000, 2_000));
    expect(g.questionStartedAt).toBeNull();
    expect(() => answerQuestion(g, 0, 1, 6_000)).toThrow('noch nicht gestartet');
  });
});

describe('Inaktivität', () => {
  it('erinnert nach 24 Stunden genau einmal', () => {
    const g = newGame();
    expect(checkInactivity(g, 23 * HOUR)).toEqual({ kind: 'ok' });
    expect(checkInactivity(g, 24 * HOUR)).toEqual({ kind: 'reminder', slot: 0 });
    expect(checkInactivity(markReminderSent(g), 30 * HOUR)).toEqual({ kind: 'ok' });
  });

  it('warnt 4 Stunden vor dem Verfall genau einmal', () => {
    const g = markReminderSent(newGame());
    expect(checkInactivity(g, 67 * HOUR)).toEqual({ kind: 'ok' });
    expect(checkInactivity(g, 68 * HOUR)).toEqual({ kind: 'last_call', slot: 0 });
    expect(checkInactivity(markLastCallSent(g), 70 * HOUR)).toEqual({ kind: 'ok' });
    // Wurde die erste Erinnerung verpasst (Server aus), kommt nur noch die Warnung.
    expect(checkInactivity(newGame(), 69 * HOUR)).toEqual({ kind: 'last_call', slot: 0 });
    expect(checkInactivity(markLastCallSent(newGame()), 69 * HOUR)).toEqual({ kind: 'ok' });
  });

  it('lässt die Partie nach 72 Stunden zugunsten des Wartenden verfallen', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 0);
    // Beide spielen die erste Runde, dann ist Slot 1 am Zug und lässt die Zeit verstreichen.
    for (const slot of [0, 0, 0, 1, 1, 1] as const) ({ state: g } = answer(g, slot, 1, 10 * HOUR, 1));
    expect(checkInactivity(g, 10 * HOUR + 71 * HOUR).kind).not.toBe('expired');
    const expired = applyExpiry(g, 10 * HOUR + 72 * HOUR);
    expect(expired.status).toBe('forfeited');
    expect(expired.forfeitedBy).toBe(1);
    expect(expired.winner).toBe(0);
  });

  it('verfällt ohne Sieger, solange nicht beide die erste Runde gespielt haben', () => {
    let g = newGame();
    expect(checkInactivity(g, 72 * HOUR)).toEqual({ kind: 'lapsed', slot: 0 });
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 0);
    // Slot 1 fehlt noch eine Antwort.
    for (const slot of [0, 0, 0, 1, 1] as const) ({ state: g } = answer(g, slot, 1, 10 * HOUR, 1));
    expect(checkInactivity(g, 10 * HOUR + 72 * HOUR)).toEqual({ kind: 'lapsed', slot: 1 });
    expect(applyExpiry(g, 10 * HOUR + 72 * HOUR)).toBe(g);
  });

  it('lässt Zufallspartien vor der ersten gemeinsamen Runde schon nach 24 Stunden ohne Wertung verfallen', () => {
    const g = newGame({ mode: 'random' });
    expect(checkInactivity(g, 19 * HOUR)).toEqual({ kind: 'ok' });
    expect(checkInactivity(g, 20 * HOUR)).toEqual({ kind: 'last_call', slot: 0 });
    expect(checkInactivity(markLastCallSent(g), 23 * HOUR)).toEqual({ kind: 'ok' });
    expect(checkInactivity(g, 24 * HOUR)).toEqual({ kind: 'lapsed', slot: 0 });
  });

  it('gibt Zufallspartien nach der ersten gemeinsamen Runde wieder 72 Stunden', () => {
    const g = playRound(newGame({ mode: 'random' }), [true, true]);
    expect(checkInactivity(g, 1 + 24 * HOUR).kind).toBe('reminder');
    expect(checkInactivity(markReminderSent(g), 1 + 67 * HOUR)).toEqual({ kind: 'ok' });
    expect(checkInactivity(g, 1 + 72 * HOUR).kind).toBe('expired');
  });

  it('setzt Uhr und Erinnerungsmarke bei jeder Aktion zurück', () => {
    let g = newGame();
    g = markLastCallSent(g);
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 5 * HOUR);
    expect(g.reminderSent).toBe(false);
    expect(g.lastCallSent).toBe(false);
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

});

describe('Spieleransicht', () => {
  it('verrät die richtige Antwort erst nach dem Beantworten', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo', 3), 1);
    let view = toPlayerView(g, 0);
    expect(view.rounds[0]!.myAnswers).toEqual([]);
    expect(JSON.stringify(view)).not.toContain('correctIndex');

    ({ state: g } = answer(g, 0, 0, 2, 10));
    view = toPlayerView(g, 0);
    expect(view.rounds[0]!.myAnswers).toHaveLength(1);
    expect(view.rounds[0]!.myAnswers[0]!.correctIndex).toBe(3);
  });

  it('zeigt die Antworten des Gegners nur zu Fragen, die man selbst beantwortet hat', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    for (const choice of [1, 0, 1]) ({ state: g } = answer(g, 0, choice, 2, 1));
    // Slot 0 hat seine Runde beendet, Slot 1 noch nicht gespielt.
    expect(toPlayerView(g, 0).rounds[0]!.opponentAnswers).toEqual([]);
    expect(toPlayerView(g, 1).rounds[0]!.opponentAnswers).toBeNull();

    for (let n = 1; n <= 3; n++) {
      ({ state: g } = answer(g, 1, 1, 3, 1));
      expect(toPlayerView(g, 1).rounds[0]!.opponentAnswers).toMatchObject(g.rounds[0]!.answers[0].slice(0, n));
    }
  });

  it('zählt die Punkte des Gegners nach jeder eigenen Antwort mit', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    for (const choice of [1, 0, 1]) ({ state: g } = answer(g, 0, choice, 2, 1));
    const seen = [toPlayerView(g, 1).scores];
    for (let i = 0; i < 3; i++) {
      ({ state: g } = answer(g, 1, 0, 3, 1));
      seen.push(toPlayerView(g, 1).scores);
    }
    expect(seen).toEqual([
      [0, 0],
      [1, 0],
      [1, 0],
      [2, 0],
    ]);
  });

  it('zeigt einen Punktestand nur aus sichtbaren Antworten', () => {
    let g = newGame();
    g = chooseCategory(g, 0, 'geo', questionsFor('geo'), 1);
    for (let i = 0; i < 3; i++) ({ state: g } = answer(g, 0, 1, 2, 1));
    expect(toPlayerView(g, 1).scores).toEqual([0, 0]);
    expect(toPlayerView(g, 0).scores).toEqual([3, 0]);
  });
});

describe('Reihenfolge-Fragen', () => {
  const ordering = () => questionsFor(CATS[0]!, 0).map((q) => ({ ...q, ordering: true }));
  const open = () => startQuestion(chooseCategory(newGame(), 0, CATS[0]!, ordering(), 0), 0, 0);

  it('richtig ist nur die Folge 0; jede andere der 24 zählt als falsch', () => {
    expect(answerQuestion(open(), 0, 0, 1).result).toMatchObject({ correct: true, correctIndex: 0 });
    expect(answerQuestion(open(), 0, 23, 1).result).toMatchObject({ correct: false, timedOut: false });
    expect(() => answerQuestion(open(), 0, 24, 1)).toThrow('Ungültige Antwort');
  });

  it('lässt dieselbe Zeit wie jede Frage', () => {
    const late = GAME_CONFIG.secondsPerQuestion * 1000 + GAME_CONFIG.graceMs + 1;
    expect(answerQuestion(open(), 0, 0, late).result).toMatchObject({ correct: false, timedOut: true });
  });

  it('lässt bei Fragen mit vier Antworten weiter nur 0 bis 3 zu', () => {
    const g = startQuestion(chooseCategory(newGame(), 0, CATS[0]!, questionsFor(CATS[0]!), 0), 0, 0);
    expect(() => answerQuestion(g, 0, 4, 1)).toThrow('Ungültige Antwort');
  });
});
