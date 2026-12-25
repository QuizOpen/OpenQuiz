import { orderingRank, type DuelKind } from '@openquiz/core';
import { describe, expect, it } from 'vitest';
import { markOf, revealOutcome, revealReview, seconds } from '../src/lib/reveal';

type Kind = DuelKind | 'choice' | 'ordering';
type Answer = 'right' | 'wrong' | 'timeout';
/** `open`: der Gegner hat die Frage noch nicht gespielt. */
type Theirs = Answer | 'open';

/** Eine Lage, aus der beide Formen des Servers gebaut werden. `points` gibt es nur bei Duellfragen. */
interface Case {
  kind: Kind;
  me: Answer;
  them: Theirs;
  points?: [mine: boolean | null, theirs: boolean | null];
}

/** Richtige Folge und eine falsche, als angezeigte Positionen. */
const SOLUTION = [2, 0, 3, 1];
const WRONG = [0, 1, 2, 3];

const isDuel = (kind: Kind): kind is DuelKind => kind === 'zoom' || kind === 'estimate';

function duelOf({ kind, them, points }: Case) {
  if (!isDuel(kind)) return null;
  const [mine, theirs] = points!;
  const side = (point: boolean | null, elapsedMs: number) => ({ point, elapsedMs, estimate: null });
  return { kind, target: null, mine: side(mine, 4200), theirs: them === 'open' ? null : side(theirs, 6000) };
}

/** Was die Seite gleich nach der Antwort hat (`Feedback`). */
function live(c: Case) {
  const ordering = c.kind === 'ordering';
  const chosen = (a: Answer) => (a === 'timeout' ? null : ordering ? (a === 'right' ? SOLUTION : WRONG) : a === 'right' ? 1 : 0);
  return {
    choice: chosen(c.me),
    correct: c.me === 'right',
    timedOut: c.me === 'timeout',
    opponent: c.them === 'open' ? null : { choice: chosen(c.them) },
    solution: ordering ? { order: SOLUTION, values: ['1', '2', '3', '4'] } : null,
    duel: duelOf(c),
  };
}

/** Dieselbe Lage als Frage des Rückblicks: gespeicherte Indizes, bei Reihenfolge-Fragen die Nummer der Folge. */
function review(c: Case) {
  const ordering = c.kind === 'ordering';
  const order = (a: Answer) => (a === 'right' ? [0, 1, 2, 3] : [1, 0, 2, 3]);
  const stored = (a: Answer) => (a === 'timeout' ? null : ordering ? orderingRank(order(a)) : a === 'right' ? 0 : 1);
  return {
    myChoice: stored(c.me),
    correct: c.me === 'right',
    opponentAnswer: c.them === 'open' ? null : { choice: stored(c.them) },
    duel: duelOf(c),
    ordering: ordering
      ? {
          values: ['1', '2', '3', '4'],
          mine: c.me === 'timeout' ? null : order(c.me),
          theirs: c.them === 'open' || c.them === 'timeout' ? null : order(c.them),
        }
      : null,
  };
}

/** Lagen, die es schon während der Partie gibt: Live und Rückblick sagen dasselbe. */
const RUNNING: [string, Case, { verdict: string | null; pointLine: string | null; opponentLine: string | null }][] = [
  ['Textfrage, Gegner noch dran', { kind: 'choice', me: 'right', them: 'open' }, { verdict: 'game.correct', pointLine: null, opponentLine: null }],
  ['Textfrage, seine Zeit lief ab', { kind: 'choice', me: 'wrong', them: 'timeout' }, { verdict: 'game.wrong', pointLine: null, opponentLine: 'game.opponentTimedOut' }],
  ['Textfrage, meine Zeit lief ab', { kind: 'choice', me: 'timeout', them: 'right' }, { verdict: 'game.timeUp', pointLine: null, opponentLine: null }],
  ['Reihenfolge, er lag richtig', { kind: 'ordering', me: 'right', them: 'right' }, { verdict: 'game.correct', pointLine: null, opponentLine: 'order.opponentRight' }],
  ['Reihenfolge, er lag falsch', { kind: 'ordering', me: 'wrong', them: 'wrong' }, { verdict: 'game.wrong', pointLine: null, opponentLine: 'order.opponentWrong' }],
  ['Reihenfolge, seine Zeit lief ab', { kind: 'ordering', me: 'right', them: 'timeout' }, { verdict: 'game.correct', pointLine: null, opponentLine: 'game.opponentTimedOut' }],
  ['Reihenfolge, Gegner noch dran', { kind: 'ordering', me: 'timeout', them: 'open' }, { verdict: 'game.timeUp', pointLine: null, opponentLine: null }],
  ['Zoom, ich war schneller', { kind: 'zoom', me: 'right', them: 'right', points: [true, false] }, { verdict: 'game.correct', pointLine: 'game.pointMe', opponentLine: null }],
  ['Zoom, er war schneller', { kind: 'zoom', me: 'right', them: 'right', points: [false, true] }, { verdict: 'game.correct', pointLine: 'game.pointOpponent', opponentLine: null }],
  ['Zoom, gleich schnell', { kind: 'zoom', me: 'right', them: 'right', points: [true, true] }, { verdict: 'game.correct', pointLine: 'game.pointBoth', opponentLine: null }],
  ['Zoom, beide falsch', { kind: 'zoom', me: 'wrong', them: 'wrong', points: [false, false] }, { verdict: 'game.wrong', pointLine: 'game.pointNone', opponentLine: null }],
  ['Zoom, seine Zeit lief ab', { kind: 'zoom', me: 'right', them: 'timeout', points: [true, false] }, { verdict: 'game.correct', pointLine: 'game.pointMe', opponentLine: 'game.opponentTimedOut' }],
  ['Zoom richtig, Punkt offen', { kind: 'zoom', me: 'right', them: 'open', points: [null, null] }, { verdict: 'game.correct', pointLine: 'zoom.pending', opponentLine: null }],
  // Er kann den Punkt noch holen, darum nicht „Kein Punkt“.
  ['Zoom falsch, Gegner noch dran', { kind: 'zoom', me: 'wrong', them: 'open', points: [false, null] }, { verdict: 'game.wrong', pointLine: null, opponentLine: null }],
  ['Schätzen, näher dran', { kind: 'estimate', me: 'wrong', them: 'wrong', points: [true, false] }, { verdict: null, pointLine: 'game.pointMe', opponentLine: null }],
  ['Schätzen ohne Tipp', { kind: 'estimate', me: 'timeout', them: 'wrong', points: [false, true] }, { verdict: 'game.timeUp', pointLine: 'game.pointOpponent', opponentLine: null }],
  // Dass er nicht getippt hat, steht schon am Regler.
  ['Schätzen, er ohne Tipp', { kind: 'estimate', me: 'right', them: 'timeout', points: [true, false] }, { verdict: null, pointLine: 'game.pointMe', opponentLine: null }],
  ['Schätzen, Punkt offen', { kind: 'estimate', me: 'wrong', them: 'open', points: [null, null] }, { verdict: null, pointLine: 'estimate.pending', opponentLine: null }],
];

describe('Auflösung während der Partie', () => {
  it.each(RUNNING)('%s', (_name, c, expected) => {
    expect(revealOutcome(live(c))).toMatchObject(expected);
    expect(revealReview(review(c), false)).toMatchObject(expected);
  });
});

describe('Auflösung nach Aufgabe oder Verfall', () => {
  it.each([
    ['nur ich habe richtig geantwortet', { kind: 'zoom', me: 'right', them: 'open', points: [true, null] }, 'game.pointMe'],
    ['nur ich habe getippt', { kind: 'estimate', me: 'wrong', them: 'open', points: [true, null] }, 'game.pointMe'],
    ['ich lag falsch', { kind: 'zoom', me: 'wrong', them: 'open', points: [false, null] }, 'game.pointNone'],
    ['ohne Tipp', { kind: 'estimate', me: 'timeout', them: 'open', points: [false, null] }, 'game.pointNone'],
    ['Textfrage', { kind: 'choice', me: 'right', them: 'open' }, null],
  ] as const)('%s', (_name, c, point) => {
    expect(revealReview(review(c as Case), true).pointLine).toBe(point);
  });
});

describe('Zoomfrage in einem Satz', () => {
  it.each([
    ['Urteil und Punkt', { me: 'right', them: 'right', points: [true, false] }, ['game.correct', 'game.pointMe']],
    ['richtig, aber zu langsam', { me: 'right', them: 'right', points: [false, true] }, ['zoom.slower']],
    ['falsch, der Gegner hat den Punkt', { me: 'wrong', them: 'right', points: [false, true] }, ['game.wrong', 'game.pointOpponent']],
    ['falsch, Gegner noch dran', { me: 'wrong', them: 'open', points: [false, null] }, ['game.wrong']],
    ['Zeit abgelaufen, Gegner noch dran', { me: 'timeout', them: 'open', points: [false, null] }, ['game.timeUp']],
    ['Punkt offen', { me: 'right', them: 'open', points: [null, null] }, ['game.correct', 'zoom.pending']],
  ] as const)('%s', (_name, c, sentence) => {
    expect(revealOutcome(live({ kind: 'zoom', ...c } as Case)).oneSentence).toEqual(sentence);
  });

  it('gibt es nur bei Zoomfragen', () => {
    expect(revealOutcome(live({ kind: 'choice', me: 'right', them: 'open' })).oneSentence).toBeNull();
    expect(revealOutcome(live({ kind: 'estimate', me: 'right', them: 'open', points: [null, null] })).oneSentence).toBeNull();
  });
});

describe('Zeichen und Zeiten', () => {
  it.each(['choice', 'ordering', 'zoom', 'estimate'] as const)('sagt bei %s, ob die eigene Zeit ablief', (kind) => {
    const c = (me: Answer): Case => ({ kind, me, them: 'right', points: [false, true] });
    expect(revealOutcome(live(c('timeout'))).timedOut).toBe(true);
    expect(revealReview(review(c('timeout')), false).timedOut).toBe(true);
    expect(revealReview(review(c('wrong')), false).timedOut).toBe(false);
  });

  it('Zeiten stehen nur bei Zoomfragen', () => {
    const zoom: Case = { kind: 'zoom', me: 'right', them: 'right', points: [true, false] };
    expect(revealOutcome(live(zoom)).times).toEqual({ mine: 4200, theirs: 6000 });
    expect(revealReview(review(zoom), false).times).toEqual({ mine: 4200, theirs: 6000 });
    expect(revealOutcome(live({ ...zoom, them: 'open', points: [null, null] })).times).toEqual({ mine: 4200, theirs: null });
    expect(revealOutcome(live({ ...zoom, kind: 'estimate' })).times).toEqual({ mine: null, theirs: null });
  });

  it('das Zeichen der eigenen Antwort folgt dem Punkt', () => {
    expect(revealOutcome(live({ kind: 'zoom', me: 'right', them: 'right', points: [false, true] })).mark).toBe('miss');
    expect(revealOutcome(live({ kind: 'zoom', me: 'right', them: 'open', points: [null, null] })).mark).toBe('pending');
    expect(revealOutcome(live({ kind: 'choice', me: 'right', them: 'open' })).mark).toBe('point');
  });

  it.each([
    ['nicht beantwortet', undefined, 'unplayed'],
    ['Punkt', { correct: false, point: true }, 'point'],
    ['richtig, aber der Gegner war schneller', { correct: true, point: false }, 'miss'],
    ['Punkt offen', { correct: true, point: null }, 'pending'],
    ['ein älterer Server ohne Punkte, richtig', { correct: true }, 'point'],
    ['ein älterer Server ohne Punkte, falsch', { correct: false }, 'miss'],
  ])('%s', (_name, answer, mark) => {
    expect(markOf(answer)).toBe(mark);
  });

  it('zeigt eine Nachkommastelle in der Schreibweise der Sprache', () => {
    expect(seconds(4200, 'de')).toBe('4,2 s');
    expect(seconds(4000, 'en')).toBe('4.0 s');
  });
});
