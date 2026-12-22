import { describe, expect, it } from 'vitest';
import { markOf, pointWinner, seconds } from '../src/lib/duel';

describe('markOf', () => {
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
});

describe('pointWinner', () => {
  const side = (point: boolean | null) => ({ point, elapsedMs: 1, estimate: null });

  it.each([
    [true, false, 'me'],
    [false, true, 'opponent'],
    [true, true, 'both'],
    [false, false, 'none'],
  ] as const)('ich %s, Gegner %s: %s', (mine, theirs, winner) => {
    expect(pointWinner({ kind: 'zoom', target: null, mine: side(mine), theirs: side(theirs) })).toBe(winner);
  });

  it('sagt nichts, solange der Punkt offen ist oder die Frage keinen Vergleich hat', () => {
    expect(pointWinner({ kind: 'zoom', target: null, mine: side(null), theirs: null })).toBeNull();
    expect(pointWinner({ kind: 'zoom', target: null, mine: side(false), theirs: null })).toBeNull();
    expect(pointWinner(null)).toBeNull();
    expect(pointWinner(undefined)).toBeNull();
  });
});

describe('seconds', () => {
  it('zeigt eine Nachkommastelle in der Schreibweise der Sprache', () => {
    expect(seconds(4200, 'de')).toBe('4,2 s');
    expect(seconds(4000, 'en')).toBe('4.0 s');
  });
});
