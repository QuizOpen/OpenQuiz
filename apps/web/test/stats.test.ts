import { describe, expect, it } from 'vitest';
import { highlights, nextSort, pct, sortPlayers } from '../src/lib/stats';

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

describe('sortPlayers', () => {
  const player = (id: string, nickname: string, rate: number, answers: number) => ({ id, nickname, rate, answers, games: 1, elo: 1000 });
  const list = [player('2', 'Ben', 0.5, 30), player('3', 'Änne', 0.9, 10), player('1', 'Cem', 0.5, 20)];
  const names = (key: 'nickname' | 'rate' | 'answers', descending: boolean) => sortPlayers(list, { key, descending }).map((p) => p.nickname);

  it('sortiert nach Zahlen in beide Richtungen und nach Namen mit Umlauten', () => {
    expect(names('answers', true)).toEqual(['Ben', 'Cem', 'Änne']);
    expect(names('answers', false)).toEqual(['Änne', 'Cem', 'Ben']);
    expect(names('nickname', false)).toEqual(['Änne', 'Ben', 'Cem']);
  });

  it('entscheidet bei Gleichstand über die id und lässt die Liste unverändert', () => {
    expect(names('rate', true)).toEqual(['Änne', 'Cem', 'Ben']);
    expect(names('rate', false)).toEqual(['Cem', 'Ben', 'Änne']);
    expect(list.map((p) => p.id)).toEqual(['2', '3', '1']);
  });

  it('kehrt beim zweiten Klick die Richtung um', () => {
    const byElo = nextSort({ key: 'answers', descending: true }, 'elo');
    expect(byElo).toEqual({ key: 'elo', descending: true });
    expect(nextSort(byElo, 'elo')).toEqual({ key: 'elo', descending: false });
    expect(nextSort(byElo, 'nickname')).toEqual({ key: 'nickname', descending: false });
  });
});
