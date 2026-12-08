import { describe, expect, it } from 'vitest';
import {
  ROUND_BANDS,
  bandOf,
  fallbackOrder,
  pickCategoryChoices,
  pickQuestions,
  seededRng,
  shuffle,
  type Band,
  type PoolQuestion,
} from '../src';

const pool = (category: string, n: number): PoolQuestion[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${category}-${i}`, categoryId: category, correctIndex: i % 4 }));

describe('Zufall', () => {
  it('ist mit gleichem Seed reproduzierbar', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('mischt, ohne die Eingabe zu verändern', () => {
    const input = [1, 2, 3, 4, 5, 6];
    const out = shuffle(input, seededRng(1));
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...out].sort()).toEqual(input);
  });
});

describe('pickCategoryChoices', () => {
  const cats = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];

  it('liefert sechs Angebote mit je drei verschiedenen Kategorien', () => {
    const out = pickCategoryChoices(cats, seededRng(7));
    expect(out).toHaveLength(6);
    for (const choices of out) {
      expect(choices).toHaveLength(3);
      expect(new Set(choices).size).toBe(3);
    }
  });

  it('verteilt die Kategorien gleichmäßig über die Runden', () => {
    const out = pickCategoryChoices(cats, seededRng(7)).flat();
    const counts = new Map<string, number>();
    for (const c of out) counts.set(c, (counts.get(c) ?? 0) + 1);
    // 18 Plätze auf 12 Kategorien: jede kommt ein- oder zweimal vor.
    for (const count of counts.values()) expect(count).toBeLessThanOrEqual(2);
    expect(counts.size).toBe(12);
  });

  it('weigert sich bei zu wenigen Kategorien', () => {
    expect(() => pickCategoryChoices(['a', 'b'], seededRng(1))).toThrow();
  });
});

describe('pickQuestions', () => {
  it('bevorzugt Fragen, die kein Spieler gesehen hat', () => {
    const questions = pool('geo', 10);
    const seen = new Set(questions.slice(0, 7).map((q) => q.id));
    for (let seed = 0; seed < 20; seed++) {
      const picked = pickQuestions(questions, 'geo', new Set(), seen, seededRng(seed));
      expect(picked.every((q) => !seen.has(q.id))).toBe(true);
    }
  });

  it('fällt auf gesehene Fragen zurück, wenn der Pool zu klein ist', () => {
    const questions = pool('geo', 4);
    const seen = new Set(questions.slice(0, 3).map((q) => q.id));
    const picked = pickQuestions(questions, 'geo', new Set(), seen, seededRng(3));
    expect(picked).toHaveLength(3);
    expect(picked.some((q) => !seen.has(q.id))).toBe(true);
  });

  it('schließt bereits in der Partie verwendete Fragen aus', () => {
    const questions = pool('geo', 4);
    const exclude = new Set(['geo-0']);
    const picked = pickQuestions(questions, 'geo', exclude, new Set(), seededRng(5));
    expect(picked.map((q) => q.id)).not.toContain('geo-0');
  });

  it('nimmt nur Fragen der gewählten Kategorie', () => {
    const questions = [...pool('geo', 5), ...pool('art', 5)];
    const picked = pickQuestions(questions, 'art', new Set(), new Set(), seededRng(2));
    expect(picked.every((q) => q.categoryId === 'art')).toBe(true);
  });

  it('wirft einen Fehler, wenn zu wenige Fragen da sind', () => {
    expect(() => pickQuestions(pool('geo', 2), 'geo', new Set(), new Set(), seededRng(1))).toThrow('nur 2 von 3');
  });
});

describe('pickQuestions mit Bändern', () => {
  const bands = (spec: Record<string, Band>) => (q: PoolQuestion) => spec[q.id] ?? 'medium';

  it('nimmt je eine Frage aus jedem Band', () => {
    const questions = pool('geo', 9);
    const spec = Object.fromEntries(questions.map((q, i) => [q.id, ROUND_BANDS[i % 3]!]));
    for (let seed = 0; seed < 20; seed++) {
      const picked = pickQuestions(questions, 'geo', new Set(), new Set(), seededRng(seed), 3, { bandOf: bands(spec) });
      expect(picked.map((q) => spec[q.id]).sort()).toEqual(['easy', 'hard', 'medium']);
    }
  });

  it('mischt die Reihenfolge der Bänder', () => {
    const questions = pool('geo', 3);
    const spec: Record<string, Band> = { 'geo-0': 'easy', 'geo-1': 'medium', 'geo-2': 'hard' };
    const firsts = new Set<string>();
    for (let seed = 0; seed < 30; seed++) {
      firsts.add(pickQuestions(questions, 'geo', new Set(), new Set(), seededRng(seed), 3, { bandOf: bands(spec) })[0]!.id);
    }
    expect(firsts.size).toBe(3);
  });

  it('weicht bei leerem Band erst auf ungesehene Fragen des Nachbarbands aus, dann auf gesehene', () => {
    // Kein schweres Band. Mittel: eine ungesehene, zwei gesehene; leicht: eine gesehene.
    const questions = pool('geo', 4);
    const spec: Record<string, Band> = { 'geo-0': 'easy', 'geo-1': 'medium', 'geo-2': 'medium', 'geo-3': 'medium' };
    const seen = new Set(['geo-0', 'geo-2', 'geo-3']);
    for (let seed = 0; seed < 10; seed++) {
      const picked = pickQuestions(questions, 'geo', new Set(), seen, seededRng(seed), 3, { bandOf: bands(spec) }).map((q) => q.id);
      // Die ungesehene Frage wird immer genommen, leicht behält seine (gesehene) Frage.
      expect(picked).toContain('geo-1');
      expect(picked).toContain('geo-0');
    }
  });

  it('ordnet Fragen nach Trefferquote ein, unterhalb der Mindestmenge als mittel', () => {
    expect(bandOf({ answers: 19, correct: 19 }, 20)).toBe('medium');
    expect(bandOf(undefined, 20)).toBe('medium');
    expect(bandOf({ answers: 20, correct: 17 }, 20)).toBe('easy');
    expect(bandOf({ answers: 20, correct: 16 }, 20)).toBe('medium');
    expect(bandOf({ answers: 20, correct: 11 }, 20)).toBe('medium');
    expect(bandOf({ answers: 20, correct: 10 }, 20)).toBe('hard');
  });

  it('lässt mittel in das Band ausweichen, dessen Grenze näher an 2/3 liegt', () => {
    expect(fallbackOrder('medium')).toEqual(['medium', 'hard', 'easy']);
    expect(fallbackOrder('medium', { easyAbove: 0.7, hardBelow: 0.4 })).toEqual(['medium', 'easy', 'hard']);
    expect(fallbackOrder('hard')).toEqual(['hard', 'medium', 'easy']);
  });
});
