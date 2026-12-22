import { describe, expect, it } from 'vitest';
import { sameOrder, solvedEntries, togglePick } from '../src/lib/order';

describe('Antippen', () => {
  it('nummeriert in der Folge des Antippens; nochmal antippen nimmt zurück und die späteren rücken auf', () => {
    let picked: number[] = [];
    for (const position of [2, 0, 3]) picked = togglePick(picked, position);
    expect(picked).toEqual([2, 0, 3]);
    expect(togglePick(picked, 0)).toEqual([2, 3]);
  });
});

describe('Auflösung', () => {
  const answers = ['Titanic', 'Der weiße Hai', 'E.T.', 'Alien'];
  const values = ['1997', '1975', '1982', '1979'];

  it('stellt die Einträge in die richtige Folge, mit Wert und eigenem Platz', () => {
    expect(solvedEntries(answers, values, [1, 3, 2, 0], [1, 3, 0, 2])).toEqual([
      { text: 'Der weiße Hai', value: '1975', mine: 1 },
      { text: 'Alien', value: '1979', mine: 2 },
      { text: 'E.T.', value: '1982', mine: 4 },
      { text: 'Titanic', value: '1997', mine: 3 },
    ]);
  });

  it('nennt ohne Antwort keinen Platz', () => {
    expect(solvedEntries(answers, values, [1, 3, 2, 0], null).map((e) => e.mine)).toEqual([null, null, null, null]);
  });

  it('vergleicht Folgen Platz für Platz', () => {
    expect(sameOrder([1, 0], [1, 0])).toBe(true);
    expect(sameOrder([1, 0], [0, 1])).toBe(false);
  });
});
