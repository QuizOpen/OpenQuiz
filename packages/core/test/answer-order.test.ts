import { describe, expect, it } from 'vitest';
import { answerOrder } from '../src/random';

describe('Reihenfolge der Antworten', () => {
  it('ist eine Permutation von 0 bis 3', () => {
    for (let i = 0; i < 200; i++) expect([...answerOrder(`k${i}`)].sort()).toEqual([0, 1, 2, 3]);
  });

  it('ist für denselben Schlüssel stabil', () => {
    expect(answerOrder('partie:0:1:2')).toEqual(answerOrder('partie:0:1:2'));
  });

  it('verteilt die richtige Antwort gleichmäßig auf alle Positionen', () => {
    const position = [0, 0, 0, 0];
    const orders = new Set<string>();
    for (let i = 0; i < 2400; i++) {
      const order = answerOrder(`spiel-${i}:${i % 2}:${i % 6}:${i % 3}`);
      position[order.indexOf(0)]!++;
      orders.add(order.join(''));
    }
    expect(orders.size).toBe(24); // alle möglichen Reihenfolgen kommen vor
    for (const n of position) expect(n).toBeGreaterThan(450); // erwartet 600 je Position
  });
});
