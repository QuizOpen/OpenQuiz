import { describe, expect, it } from 'vitest';
import { ORDERINGS, orderingFromRank, orderingRank } from '../src';

describe('Reihenfolge als Zahl', () => {
  it('die richtige Folge ist 0, die umgekehrte die letzte', () => {
    expect(orderingRank([0, 1, 2, 3])).toBe(0);
    expect(orderingRank([3, 2, 1, 0])).toBe(ORDERINGS - 1);
  });

  it('jede Folge hat genau eine Nummer und kommt aus ihr zurück', () => {
    const seen = new Set<string>();
    for (let rank = 0; rank < ORDERINGS; rank++) {
      const order = orderingFromRank(rank);
      expect([...order].sort()).toEqual([0, 1, 2, 3]);
      expect(orderingRank(order)).toBe(rank);
      seen.add(order.join());
    }
    expect(seen.size).toBe(ORDERINGS);
  });

  it('lehnt unvollständige, doppelte und fremde Einträge ab', () => {
    for (const bad of [[0, 1, 2], [0, 0, 1, 2], [0, 1, 2, 4], [0, 1, 2, 3, 0], [-1, 0, 1, 2]]) {
      expect(orderingRank(bad)).toBe(-1);
    }
  });
});
