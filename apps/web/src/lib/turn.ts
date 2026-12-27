/**
 * Ablauf eines Zugs auf der Spielseite: Kategorie wählen, Zug starten, Kategorie einblenden,
 * Frage holen, Countdown, Antwort, Rückmeldung, nächste Frage. Bei einer Zoomfrage misst der Ablauf außerdem die
 * Antwortzeit, die zählt: ab dem Moment, in dem das Bild zu sehen ist (ADR 0007).
 *
 * Die eine Regel, die hier wacht: Die Frage (und damit die Uhr auf dem Server) wird nur nach einer
 * Handlung des Spielers geholt, nie durch Nachladen, Polling oder Sichtbarkeitswechsel.
 * Netz und Zeit kommen von außen, damit der Ablauf ohne Browser testbar ist.
 */
import type { AnswerOutcome, GameDetail, Question } from './api';

/** Eine angezeigte Position, bei Reihenfolge-Fragen alle vier in der gewählten Folge. */
export type Choice = number | number[];

export interface Feedback {
  /** Die eigene Wahl; `null` ohne Antwort. */
  choice: Choice | null;
  correct: boolean;
  correctIndex: number;
  timedOut: boolean;
  /** Wahl des Gegners in eigener Reihenfolge, sobald er die Frage gespielt hat (siehe `AnswerOutcome`). */
  opponent: { choice: Choice | null } | null;
  /** Bei Reihenfolge-Fragen die richtige Folge und die Werte, erst mit der Auflösung bekannt. */
  solution: AnswerOutcome['solution'];
  /** Vollständige Angaben zum Bild einer Bildfrage, erst mit der Auflösung bekannt. */
  imageCredit: AnswerOutcome['imageCredit'];
  /** Der Vergleich einer Duellfrage. */
  duel: AnswerOutcome['duel'];
}

/** Was die Seite über den Zug anzeigt. Die Seite übergibt ein `$state`-Objekt, damit Änderungen reaktiv sind. */
export interface TurnView {
  detail: GameDetail | null;
  question: Question | null;
  feedback: Feedback | null;
  /** Kategorie, die vor der ersten Frage einer Runde eingeblendet wird. */
  intro: string | null;
  timeLeft: number;
  /** Zoomfrage: ab dieser Millisekunde weitet sich der Ausschnitt; `null`, solange das Bild noch lädt. */
  zoomFrom: number | null;
  /** Stand des Reglers einer Schätzfrage, `null`, solange der Spieler ihn nicht bewegt hat. */
  guess: number | null;
  /** Der Spieler hat seinen Zug selbst gestartet (oder ist in dieser Sitzung mitten im Zug). */
  started: boolean;
  busy: boolean;
  error: string;
}

export interface TurnApi {
  load(): Promise<GameDetail>;
  /** Liefert die offene Frage und startet damit die Uhr auf dem Server. */
  startQuestion(): Promise<Question>;
  /** `estimate`: der Tipp einer Schätzfrage. `clientMs`: die gemessene Antwortzeit einer Zoomfrage. */
  answer(choice: Choice | null, estimate?: number, clientMs?: number): Promise<AnswerOutcome>;
  chooseCategory(categoryId: string): Promise<GameDetail>;
}

export interface TurnClock {
  now(): number;
  sleep(ms: number): Promise<void>;
  /** Ruft `fn` regelmäßig auf; die Rückgabe beendet das. */
  every(ms: number, fn: () => void): () => void;
}

/**
 * `opponentMs`: Zeigt die Auflösung auch die Wahl des Gegners, bleibt sie so viel länger stehen.
 * `estimateMs`: ebenso bei Schätzfragen; dort sind bis zu drei Zahlen zu lesen.
 * `zoomMs`: Bei Zoomfragen erscheint erst im Zeitraffer das ganze Bild, und es ist zu lesen, wer den Punkt hat.
 * `orderingMs`: Die Auflösung einer Reihenfolge-Frage nennt vier Werte, das liest sich nicht so schnell.
 * `feedbackLastMs`: Auflösung der letzten Frage eines Zugs. Danach wechselt die Seite zum Gegner oder
 * zum Ergebnis; ohne eigene, längere Pause verschwindet die richtige Antwort sofort.
 */
export const TURN_TIMING = { introMs: 1900, introReducedMs: 600, feedbackMs: 1500, feedbackLastMs: 2500, opponentMs: 800, estimateMs: 2000, zoomMs: 2000, orderingMs: 2500, tickMs: 100 } as const;

export function emptyTurnView(): TurnView {
  return { detail: null, question: null, feedback: null, intro: null, timeLeft: 0, zoomFrom: null, guess: null, started: false, busy: false, error: '' };
}

export const browserClock: TurnClock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  every: (ms, fn) => {
    const handle = setInterval(fn, ms);
    return () => clearInterval(handle);
  },
};

export interface TurnOptions {
  errorText: (e: unknown) => string;
  reducedMotion?: () => boolean;
}

export interface Turn {
  /** Lädt die Partie neu (Polling, Sichtbarkeit). Startet nie eine Frage, die der Spieler nicht begonnen hat. */
  load(): Promise<void>;
  /** Der Spieler beginnt seinen Antwort-Zug. */
  start(): Promise<void>;
  chooseCategory(categoryId: string): Promise<void>;
  /**
   * Antwort auf die angezeigte Frage; `null`, wenn die Zeit abgelaufen ist. Bei einer Schätzfrage immer `null`: Dort
   * gilt der Stand des Reglers (`view.guess`), auch wenn die Zeit abläuft, bevor der Spieler ihn abgibt.
   */
  answer(choice: Choice | null): Promise<void>;
  /** Das Bild der Zoomfrage ist zu sehen; mit `loaded: false` ließ es sich nicht laden. */
  imageShown(loaded: boolean): void;
  /** Übernimmt eine Partie aus einer anderen Aktion (z. B. Aufgabe). */
  show(detail: GameDetail): void;
  dispose(): void;
}

export function createTurn(view: TurnView, api: TurnApi, clock: TurnClock, opts: TurnOptions): Turn {
  let stopCountdown: (() => void) | null = null;
  /** Seit wann das Bild der Zoomfrage zu sehen ist; `null` ohne eigene Zeitmessung. */
  let shownAt: number | null = null;
  /** Zählt die Abbrüche: Wer nach einem Warten eine ältere Zahl sieht, gehört zu einer verlassenen Seite oder Partie. */
  let generation = 0;

  const fail = (e: unknown) => (view.error = opts.errorText(e));

  const stop = () => {
    stopCountdown?.();
    stopCountdown = null;
  };

  const myAnswerTurn = (): { roundIndex: number } | null => {
    const d = view.detail;
    const turn = d?.view?.turn;
    if (d?.status !== 'active' || !turn || turn.slot !== d.view!.mySlot || turn.action !== 'answer') return null;
    return turn;
  };

  function countdown(seconds: number) {
    stop();
    const deadline = clock.now() + seconds * 1000;
    view.timeLeft = seconds;
    stopCountdown = clock.every(TURN_TIMING.tickMs, () => {
      view.timeLeft = Math.max(0, (deadline - clock.now()) / 1000);
      if (view.timeLeft <= 0) {
        stop();
        void answer(null);
      }
    });
  }

  /** Holt die Frage, wenn der Spieler gerade eine beantworten muss und seinen Zug begonnen hat. */
  async function sync() {
    const turn = myAnswerTurn();
    if (!turn) {
      // Die Auflösung der letzten Frage bleibt stehen, auch wenn Polling den neuen Stand schon geladen hat.
      if (view.feedback) return;
      view.started = false;
      view.question = null;
      stop();
      return;
    }
    if (!view.started || view.question || view.feedback || view.intro) return;
    const current = generation;
    try {
      const round = view.detail!.view!.rounds[turn.roundIndex];
      // Vor der ersten Frage der Runde die Kategorie ankündigen; die Uhr startet erst danach.
      if (round && round.myAnswers.length === 0 && round.categoryId) {
        view.intro = round.categoryId;
        await clock.sleep(opts.reducedMotion?.() ? TURN_TIMING.introReducedMs : TURN_TIMING.introMs);
        if (current !== generation) return;
        view.intro = null;
      }
      const question = await api.startQuestion();
      if (current !== generation) return;
      view.zoomFrom = null;
      shownAt = null;
      view.guess = null;
      view.question = question;
      countdown(view.question.secondsLeft);
    } catch (e) {
      if (current !== generation) return;
      // Zurück zum Start-Knopf: Sonst holte der nächste Tab-Wechsel die Frage ohne neuen Klick.
      view.started = false;
      view.intro = null;
      fail(e);
    }
  }

  async function load() {
    const current = generation;
    try {
      const detail = await api.load();
      if (current !== generation) return;
      view.detail = detail;
      view.error = '';
      await sync();
    } catch (e) {
      if (current === generation) fail(e);
    }
  }

  async function answer(choice: Choice | null) {
    if (!view.question || view.busy || view.feedback) return;
    // Vor dem Bild gibt es nichts zu erkennen; nur der Zeitablauf geht durch.
    if (choice !== null && view.question.duel === 'zoom' && view.zoomFrom === null) return;
    const clientMs = shownAt === null ? undefined : Math.round(view.zoomFrom! + clock.now() - shownAt);
    view.busy = true;
    stop();
    const current = generation;
    try {
      const guess = view.question.estimate ? view.guess : null;
      const out = await api.answer(choice, guess ?? undefined, clientMs);
      if (current !== generation) return;
      view.feedback = { choice, correct: out.correct, correctIndex: out.correctIndex, timedOut: out.timedOut, opponent: out.opponentAnswer, imageCredit: out.imageCredit, duel: out.duel, solution: out.solution };
      view.detail = out.game;
    } catch (e) {
      if (current !== generation) return;
      // Ob die Antwort angekommen ist, weiß nur der Server: Die Frage verwerfen, weiter geht es mit dem Start-Knopf.
      view.question = null;
      view.started = false;
      view.busy = false;
      await load();
      // Erst nach dem Laden, das eine alte Meldung wegräumt.
      if (current === generation) fail(e);
      return;
    }
    // Endet mit dieser Antwort der Zug (Gegner dran oder Partie vorbei), bleibt die Auflösung länger stehen.
    const pause = myAnswerTurn() ? TURN_TIMING.feedbackMs : TURN_TIMING.feedbackLastMs;
    const reading =
      view.feedback?.duel?.kind === 'estimate'
        ? TURN_TIMING.estimateMs
        : (view.feedback?.opponent ? TURN_TIMING.opponentMs : 0) +
          (view.feedback?.solution ? TURN_TIMING.orderingMs : 0) +
          (view.feedback?.duel?.kind === 'zoom' ? TURN_TIMING.zoomMs : 0);
    await clock.sleep(pause + reading);
    if (current !== generation) return;
    view.feedback = null;
    view.question = null;
    view.busy = false;
    await sync();
  }

  return {
    load,
    answer,
    imageShown(loaded) {
      const q = view.question;
      if (!q || q.duel !== 'zoom' || view.zoomFrom !== null) return;
      // Nach einem Neuladen geht es dort weiter, wo die Uhr des Servers steht. Ohne Bild zählt nur dessen Messung.
      view.zoomFrom = loaded ? Math.round((q.secondsLimit - q.secondsLeft) * 1000) : q.secondsLimit * 1000;
      shownAt = loaded ? clock.now() : null;
    },
    async start() {
      // Ein neuer Versuch räumt die alte Meldung weg, damit die nächste wieder auffällt.
      view.error = '';
      view.started = true;
      await sync();
    },
    async chooseCategory(categoryId) {
      view.busy = true;
      view.error = '';
      const current = generation;
      try {
        const detail = await api.chooseCategory(categoryId);
        if (current !== generation) return;
        view.detail = detail;
        view.started = true;
        await sync();
      } catch (e) {
        if (current === generation) fail(e);
      }
      view.busy = false;
    },
    show(detail) {
      view.detail = detail;
      void sync();
    },
    dispose() {
      generation++;
      stop();
    },
  };
}
