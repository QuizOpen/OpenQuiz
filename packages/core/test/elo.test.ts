import { describe, expect, it } from 'vitest';
import { expectedScore, updateElo } from '../src';

describe('Elo', () => {
  it('erwartet bei gleicher Wertung 50 %', () => {
    expect(expectedScore(1000, 1000)).toBeCloseTo(0.5);
  });

  it('gibt dem Stärkeren eine höhere Erwartung', () => {
    expect(expectedScore(1200, 1000)).toBeGreaterThan(0.7);
    expect(expectedScore(1000, 1200)).toBeLessThan(0.3);
  });

  it('verteilt bei gleich starken Spielern ±16', () => {
    expect(updateElo(1000, 1000, 1)).toEqual([1016, 984]);
    expect(updateElo(1000, 1000, 0)).toEqual([984, 1016]);
  });

  it('lässt ein Remis zwischen gleich Starken unverändert', () => {
    expect(updateElo(1000, 1000, 0.5)).toEqual([1000, 1000]);
  });

  it('belohnt einen Außenseitersieg stärker', () => {
    const [upset] = updateElo(900, 1300, 1);
    const [expected] = updateElo(1300, 900, 1);
    expect(upset - 900).toBeGreaterThan(expected - 1300);
  });

  it('erhält die Summe der Wertungen', () => {
    for (const score of [0, 0.5, 1] as const) {
      const [a, b] = updateElo(1137, 1042, score);
      expect(a + b).toBe(1137 + 1042);
    }
  });
});
