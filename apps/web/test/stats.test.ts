import { describe, expect, it } from 'vitest';
import { highlights, pct } from '../src/lib/stats';

describe('highlights', () => {
  const list = (n: number) => Array.from({ length: n }, (_, i) => `k${i + 1}`);

  it('hebt die ersten und die letzten drei hervor', () => {
    expect(highlights(list(12))).toEqual({ top: ['k1', 'k2', 'k3'], flop: ['k10', 'k11', 'k12'] });
  });

  it('teilt eine kurze Liste, ohne dass eine Kategorie beides ist', () => {
    expect(highlights(list(5))).toEqual({ top: ['k1', 'k2'], flop: ['k4', 'k5'] });
    expect(highlights(list(2))).toEqual({ top: ['k1'], flop: ['k2'] });
  });

  it('hebt bei weniger als zwei Kategorien nichts hervor', () => {
    expect(highlights(list(1))).toEqual({ top: [], flop: [] });
    expect(highlights([])).toEqual({ top: [], flop: [] });
  });
});

describe('pct', () => {
  it('rundet auf ganze Prozent und zeigt ohne Wert einen Strich', () => {
    expect(pct(0.666)).toBe('67 %');
    expect(pct(null)).toBe('–');
  });
});
