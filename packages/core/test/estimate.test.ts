import { describe, expect, it } from 'vitest';
import { estimatePosition, isValidEstimate, snapEstimate, type Estimate } from '../src';

const height: Estimate = { target: 2962, min: 2000, max: 4000, step: 10, unit: 'm' };

describe('Regler einer Schätzfrage', () => {
  it('nimmt an, was sich bedienen lässt und die Lösung enthält', () => {
    expect(isValidEstimate(height)).toBe(true);
    // Die Lösung muss nicht auf einem Schritt liegen: 2962 bei Zehnerschritten ist eben nicht genau zu treffen.
    expect(isValidEstimate({ target: 45.9, min: 30, max: 60, step: 0.1, unit: 'g' })).toBe(true);
  });

  it.each<[string, Partial<Estimate>]>([
    ['Lösung außerhalb', { target: 4001 }],
    ['Grenzen vertauscht', { min: 4000, max: 2000 }],
    ['zu wenige Schritte', { step: 500 }],
    ['zu viele Schritte', { step: 1 }],
    ['obere Grenze nicht erreichbar', { step: 30 }],
    ['Schritt null', { step: 0 }],
    ['keine Zahl', { max: Number.NaN }],
  ])('lehnt ab: %s', (_, change) => {
    expect(isValidEstimate({ ...height, ...change })).toBe(false);
  });

  it('rastet in den Grenzen ohne Rundungsreste ein', () => {
    expect(snapEstimate(height, 2966)).toBe(2970);
    expect(snapEstimate(height, 100)).toBe(2000);
    expect(snapEstimate(height, 9000)).toBe(4000);
    expect(snapEstimate({ min: 0, max: 5, step: 0.1, unit: null }, 0.1 + 0.2)).toBe(0.3);
  });

  it('setzt Werte außerhalb an den Rand', () => {
    expect(estimatePosition(height, 3000)).toBe(0.5);
    expect(estimatePosition(height, 100)).toBe(0);
    expect(estimatePosition(height, 9000)).toBe(1);
  });
});
