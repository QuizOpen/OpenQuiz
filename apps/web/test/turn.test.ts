import { beforeEach, describe, expect, it } from 'vitest';
import type { AnswerOutcome, GameDetail, Question } from '../src/lib/api';
import { TURN_TIMING, createTurn, emptyTurnView, type Turn, type TurnClock, type TurnView } from '../src/lib/turn';

/** Partie, in der Slot 0 die Frage `answered` der Runde 0 beantworten muss (oder der Gegner am Zug ist). */
function game(opts: { turn: 'mine' | 'theirs' | 'choose'; answered?: number }): GameDetail {
  const turn =
    opts.turn === 'choose'
      ? { slot: 0, action: 'choose_category', roundIndex: 0 }
      : { slot: opts.turn === 'mine' ? 0 : 1, action: 'answer', roundIndex: 0, questionIndex: opts.answered ?? 0 };
  const myAnswers = Array.from({ length: opts.answered ?? 0 }, () => ({ questionId: 'q', choice: 0, correct: true, elapsedMs: 1, correctIndex: 0 }));
  return {
    status: 'active',
    view: { mySlot: 0, turn, rounds: [{ categoryId: opts.turn === 'choose' ? null : 'geo', myAnswers }] },
  } as unknown as GameDetail;
}

const question = (secondsLeft = 20, duel: Question['duel'] = null) => ({ questionId: 'q', secondsLeft, secondsLimit: 20, duel }) as unknown as Question;

let view: TurnView;
let turn: Turn;
let calls: string[];
let next: { load: GameDetail; answer: GameDetail; category: GameDetail };
/** Die Frage, die der Server liefert, und die mit den Antworten gemeldeten Zeiten. */
let served: Question;
let reported: (number | undefined)[];
let now: number;
let tick: (() => void) | null;

const clock: TurnClock = {
  now: () => now,
  sleep: async () => {},
  every: (_ms, fn) => {
    tick = fn;
    return () => (tick = null);
  },
};

beforeEach(() => {
  view = emptyTurnView();
  calls = [];
  now = 0;
  served = question();
  reported = [];
  tick = null;
  next = { load: game({ turn: 'mine' }), answer: game({ turn: 'mine', answered: 1 }), category: game({ turn: 'mine' }) };
  turn = createTurn(
    view,
    {
      load: async () => (calls.push('load'), next.load),
      startQuestion: async () => (calls.push('question'), served),
      answer: async (choice, estimate, clientMs) => (reported.push(clientMs), calls.push(estimate === undefined ? `answer:${choice}` : `answer:${choice}:${estimate}`), { correct: true, correctIndex: 1, timedOut: false, game: next.answer } as unknown as AnswerOutcome),
      chooseCategory: async (id) => (calls.push(`category:${id}`), next.category),
    },
    clock,
    { errorText: (e) => String(e) },
  );
});

describe('Zug auf der Spielseite', () => {
  // Fehler: Das Polling der Spielseite hat die Frage geholt und so die Uhr gestartet,
  // ohne dass der Spieler seinen Zug angenommen hatte (siehe CODING_STANDARDS.md).
  it('holt beim Nachladen keine Frage, solange der Spieler seinen Zug nicht gestartet hat', async () => {
    await turn.load();
    await turn.load();
    expect(calls).toEqual(['load', 'load']);
    expect(view.question).toBeNull();
  });

  it('holt die Frage erst nach dem Start und startet den Countdown mit der Restzeit des Servers', async () => {
    await turn.load();
    await turn.start();
    expect(calls).toEqual(['load', 'question']);
    expect(view.question).not.toBeNull();
    expect(view.timeLeft).toBe(20);
    expect(tick).not.toBeNull();
  });

  it('holt die laufende Frage beim Nachladen nicht ein zweites Mal', async () => {
    await turn.load();
    await turn.start();
    await turn.load();
    expect(calls.filter((c) => c === 'question')).toHaveLength(1);
  });

  it('beantwortet die Frage ohne Wahl, wenn der Countdown abläuft', async () => {
    await turn.load();
    await turn.start();
    now = 20_000;
    tick!();
    await Promise.resolve();
    expect(calls).toContain('answer:null');
  });

  it('zeigt nach der Antwort die nächste Frage, ohne einen neuen Start zu verlangen', async () => {
    await turn.load();
    await turn.start();
    await turn.answer(2);
    expect(calls).toEqual(['load', 'question', 'answer:2', 'question']);
    expect(view.feedback).toBeNull();
    expect(view.busy).toBe(false);
  });

  it('beendet den Zug, wenn danach der Gegner dran ist', async () => {
    next.answer = game({ turn: 'theirs' });
    await turn.load();
    await turn.start();
    await turn.answer(0);
    expect(view.started).toBe(false);
    expect(view.question).toBeNull();
    expect(tick).toBeNull();
  });

  // Fehler: Nach der letzten Frage eines Zugs zeigte die Seite sofort den Gegner oder das Ergebnis,
  // die richtige Antwort war nicht zu sehen.
  it('zeigt die Auflösung der letzten Frage länger, auch wenn Polling währenddessen nachlädt', async () => {
    next.answer = game({ turn: 'theirs' });
    next.load = game({ turn: 'mine' });
    const seen: { ms: number; feedback: boolean; question: boolean }[] = [];
    const watching: TurnClock = {
      ...clock,
      sleep: async (ms) => {
        if (view.feedback) {
          next.load = game({ turn: 'theirs' });
          await turn.load();
        }
        seen.push({ ms, feedback: !!view.feedback, question: !!view.question });
      },
    };
    turn = createTurn(
      view,
      {
        load: async () => next.load,
        startQuestion: async () => question(),
        answer: async () => ({ correct: false, correctIndex: 3, timedOut: false, game: next.answer }) as unknown as AnswerOutcome,
        chooseCategory: async () => next.category,
      },
      watching,
      { errorText: String },
    );
    await turn.load();
    await turn.start();
    seen.length = 0;
    await turn.answer(0);
    expect(seen).toEqual([{ ms: TURN_TIMING.feedbackLastMs, feedback: true, question: true }]);
    expect(view.feedback).toBeNull();
    expect(view.question).toBeNull();
    expect(view.started).toBe(false);
  });

  it('zeigt die Wahl des Gegners mit der Auflösung und lässt sie länger stehen', async () => {
    const pauses: { ms: number; opponent: unknown }[] = [];
    const watching: TurnClock = { ...clock, sleep: async (ms) => void pauses.push({ ms, opponent: view.feedback?.opponent }) };
    const outcome = { correct: true, correctIndex: 1, timedOut: false, opponentAnswer: { choice: 2 }, game: next.answer } as unknown as AnswerOutcome;
    turn = createTurn(view, { load: async () => next.load, startQuestion: async () => question(), answer: async () => outcome, chooseCategory: async () => next.category }, watching, { errorText: String });
    await turn.load();
    await turn.start();
    pauses.length = 0;
    await turn.answer(1);
    expect(pauses[0]).toEqual({ ms: TURN_TIMING.feedbackMs + TURN_TIMING.opponentMs, opponent: { choice: 2 } });
  });

  it('startet nach der Kategoriewahl direkt die erste Frage', async () => {
    next.load = game({ turn: 'choose' });
    await turn.load();
    await turn.chooseCategory('geo');
    expect(calls).toEqual(['load', 'category:geo', 'question']);
    expect(view.busy).toBe(false);
  });

  it('kündigt vor der ersten Frage einer Runde die Kategorie an', async () => {
    const intros: (string | null)[] = [];
    const watching: TurnClock = { ...clock, sleep: async () => void intros.push(view.intro) };
    turn = createTurn(view, { load: async () => next.load, startQuestion: async () => question(), answer: async () => ({}) as AnswerOutcome, chooseCategory: async () => next.category }, watching, { errorText: String });
    await turn.load();
    await turn.start();
    expect(intros).toEqual(['geo']);
    expect(view.intro).toBeNull();
  });

  it('kehrt zum Start-Knopf zurück, wenn diese Fassung den Fragetyp nicht kann', async () => {
    turn = createTurn(
      view,
      {
        load: async () => next.load,
        startQuestion: async () => {
          throw Object.assign(new Error('Bitte aktualisiere die App'), { code: 'update_required' });
        },
        answer: async () => ({}) as AnswerOutcome,
        chooseCategory: async () => next.category,
      },
      clock,
      { errorText: (e) => (e as Error).message },
    );
    await turn.load();
    await turn.start();
    expect(view.started).toBe(false);
    expect(view.question).toBeNull();
    expect(view.error).toBe('Bitte aktualisiere die App');
  });
});

describe('Zoomfrage', () => {
  const start = async (secondsLeft = 20) => {
    served = question(secondsLeft, 'zoom');
    await turn.load();
    await turn.start();
  };

  it('meldet die Zeit ab dem Moment, in dem das Bild zu sehen ist', async () => {
    await start();
    now = 900;
    turn.imageShown(true);
    expect(view.zoomFrom).toBe(0);
    now = 4400;
    await turn.answer(2);
    expect(reported).toEqual([3500]);
  });

  it('macht nach einem Neuladen dort weiter, wo die Uhr des Servers steht', async () => {
    await start(14);
    turn.imageShown(true);
    expect(view.zoomFrom).toBe(6000);
    now = 1000;
    await turn.answer(0);
    expect(reported).toEqual([7000]);
  });

  it('lässt die Auflösung länger stehen, damit ganzes Bild und Punkt zu sehen sind', async () => {
    const pauses: number[] = [];
    const watching: TurnClock = { ...clock, sleep: async (ms) => void pauses.push(ms) };
    const outcome = { correct: true, correctIndex: 1, timedOut: false, opponentAnswer: null, duel: { kind: 'zoom', mine: { point: null }, theirs: null }, game: next.answer } as unknown as AnswerOutcome;
    turn = createTurn(view, { load: async () => next.load, startQuestion: async () => question(20, 'zoom'), answer: async () => outcome, chooseCategory: async () => next.category }, watching, { errorText: String });
    await turn.load();
    await turn.start();
    turn.imageShown(true);
    pauses.length = 0;
    await turn.answer(1);
    expect(pauses[0]).toBe(TURN_TIMING.feedbackMs + TURN_TIMING.zoomMs);
  });

  it('nimmt keine Antwort, bevor das Bild da ist, wohl aber den Zeitablauf', async () => {
    await start();
    await turn.answer(1);
    expect(reported).toEqual([]);
    await turn.answer(null);
    expect(reported).toEqual([undefined]);
  });

  it('überlässt die Zeit dem Server, wenn das Bild sich nicht laden lässt', async () => {
    await start();
    turn.imageShown(false);
    now = 3000;
    await turn.answer(1);
    expect(reported).toEqual([undefined]);
  });

  it('meldet bei anderen Fragen keine Zeit', async () => {
    await turn.load();
    await turn.start();
    turn.imageShown(true);
    await turn.answer(1);
    expect(reported).toEqual([undefined]);
  });
});

describe('Schätzfrage', () => {
  const slider = { ...question(), estimate: { min: 0, max: 100, step: 1, unit: null } } as unknown as Question;

  async function startEstimate() {
    const answered: (number | undefined)[] = [];
    turn = createTurn(
      view,
      {
        load: async () => next.load,
        startQuestion: async () => slider,
        answer: async (_choice, estimate) => (answered.push(estimate), { correct: false, correctIndex: 0, timedOut: estimate === undefined, game: next.answer } as unknown as AnswerOutcome),
        chooseCategory: async () => next.category,
      },
      clock,
      { errorText: (e) => String(e) },
    );
    await turn.load();
    await turn.start();
    return answered;
  }

  const timeOut = async () => {
    now = 21_000;
    tick!();
    await Promise.resolve();
  };

  it('gibt beim Zeitablauf den bewegten Regler ab', async () => {
    const answered = await startEstimate();
    view.guess = 42;
    await timeOut();
    expect(answered).toEqual([42]);
  });

  it('gibt ohne Bewegung nichts ab', async () => {
    const answered = await startEstimate();
    await timeOut();
    expect(answered).toEqual([undefined]);
  });

  // Fehler: Nach einem gescheiterten Abruf holte der nächste Tab-Wechsel die Frage ohne neuen Klick.
  it('holt nach einem gescheiterten Abruf die Frage erst wieder auf Klick', async () => {
    let fails = true;
    turn = createTurn(
      view,
      {
        load: async () => next.load,
        startQuestion: async () => {
          calls.push('question');
          if (fails) throw new Error('Netz');
          return served;
        },
        answer: async () => ({}) as AnswerOutcome,
        chooseCategory: async () => next.category,
      },
      clock,
      { errorText: String },
    );
    await turn.load();
    await turn.start();
    fails = false;
    await turn.load();
    expect(calls).toEqual(['question']);
    expect(view.started).toBe(false);
    await turn.start();
    expect(view.question).not.toBeNull();
  });

  // Fehler: Wer während der Einblendung die Seite verließ, bekam die Frage trotzdem, samt laufender Uhr.
  it('holt nach dem Verlassen der Seite keine Frage mehr', async () => {
    const leaving: TurnClock = { ...clock, sleep: async () => turn.dispose() };
    turn = createTurn(
      view,
      {
        load: async () => next.load,
        startQuestion: async () => (calls.push('question'), served),
        answer: async () => ({}) as AnswerOutcome,
        chooseCategory: async () => next.category,
      },
      leaving,
      { errorText: String },
    );
    await turn.load();
    await turn.start();
    expect(calls).toEqual([]);
    expect(tick).toBeNull();
  });

  // Fehler: Ging die Antwort des Servers verloren, blieb die Frage ohne Countdown und Meldung stehen.
  it('kehrt nach einer verlorenen Antwort mit Meldung zum Start-Knopf zurück', async () => {
    turn = createTurn(
      view,
      {
        load: async () => next.load,
        startQuestion: async () => served,
        answer: async () => {
          throw new Error('Netz');
        },
        chooseCategory: async () => next.category,
      },
      clock,
      { errorText: (e) => (e as Error).message },
    );
    await turn.load();
    await turn.start();
    await turn.answer(1);
    expect(view.question).toBeNull();
    expect(view.started).toBe(false);
    expect(view.busy).toBe(false);
    expect(view.error).toBe('Netz');
  });
});
