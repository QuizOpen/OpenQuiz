import { describe, expect, it } from 'vitest';
import { average, highlights, nextSort, pct, perQuestion, shortCount, sortCategories, sortPlayers, type CategorySortKey } from '../src/lib/stats';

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

describe('sortCategories', () => {
  const category = (id: string, questions: number, offered: number, chosen: number, rate: number | null) => ({ id, name: id, questions, offered, chosen, rate, answers: 0 });
  // „b“ wurde öfter gewählt als „a“, aber seltener gemessen am Angebot; „c“ stand nie zur Wahl.
  const list = [category('c', 30, 0, 0, null), category('a', 10, 4, 3, 0.4), category('b', 20, 20, 5, 0.8)];
  const ids = (key: CategorySortKey, descending: boolean) => sortCategories(list, { key, descending }, (c) => c.name).map((c) => c.id);

  it('sortiert „Gewählt“ nach Anteil', () => {
    expect(ids('picked', true)).toEqual(['a', 'b', 'c']);
    expect(ids('picked', false)).toEqual(['b', 'a', 'c']);
  });

  it('sortiert nach Fragen, Name und Trefferquote, ohne Wert immer unten', () => {
    expect(ids('questions', true)).toEqual(['c', 'b', 'a']);
    expect(ids('name', false)).toEqual(['a', 'b', 'c']);
    expect(ids('rate', true)).toEqual(['b', 'a', 'c']);
    expect(ids('rate', false)).toEqual(['a', 'b', 'c']);
  });

  it('sortiert nach Antworten je Frage, ohne Fragen unten', () => {
    const played = [{ ...list[0]!, id: 'leer', questions: 0, answers: 5 }, { ...list[1]!, answers: 10 }, { ...list[2]!, answers: 60 }];
    const by = (descending: boolean) => sortCategories(played, { key: 'perQuestion', descending }, (c) => c.name).map((c) => c.id);
    expect(by(true)).toEqual(['b', 'a', 'leer']);
    expect(by(false)).toEqual(['a', 'b', 'leer']);
  });

  it('behält ohne Wahl und bei Gleichstand die Reihenfolge des Servers', () => {
    expect(sortCategories(list, null, (c) => c.name)).toEqual(list);
    expect(ids('answers', true)).toEqual(['c', 'a', 'b']);
  });

  it('beginnt bei Namen mit A, bei Zahlen oben', () => {
    expect(nextSort(null, 'name')).toEqual({ key: 'name', descending: false });
    expect(nextSort(null, 'picked')).toEqual({ key: 'picked', descending: true });
  });
});

describe('shortCount', () => {
  it('kürzt erst ab zehntausend ab, je Sprache', () => {
    expect(shortCount(9999, 'de')).toBe('9999');
    expect(shortCount(32_000, 'de')).toBe('32K');
    expect(shortCount(32_450, 'de')).toBe('32,5K');
    expect(shortCount(456_789, 'de')).toBe('457K');
    expect(shortCount(999_999, 'de')).toBe('1 Mio.');
    expect(shortCount(1_234_567, 'de')).toBe('1,2 Mio.');
    expect(shortCount(1_234_567, 'en')).toBe('1.2M');
  });
});

describe('Antworten je Frage', () => {
  it('rundet auf ganze Zahlen, kürzt große ab und zeigt ohne Fragen einen Strich', () => {
    expect(average(perQuestion({ answers: 7, questions: 3 }), 'de')).toBe('2');
    expect(average(1234.6, 'de')).toBe('1235');
    expect(average(32_450, 'de')).toBe('32K');
    expect(average(1_234_567, 'en')).toBe('1M');
    expect(average(perQuestion({ answers: 1, questions: 4846 }), 'de')).toBe('<1');
    expect(average(perQuestion({ answers: 0, questions: 10 }), 'de')).toBe('0');
    expect(average(perQuestion({ answers: 3, questions: 0 }), 'de')).toBe('–');
  });
});
