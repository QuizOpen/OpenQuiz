import { describe, expect, it } from 'vitest';
import { CLUB, clubRanks, leaguePoints } from '../src';

describe('Ligapunkte', () => {
  it('gibt dem Sieger 3, bei Unentschieden beiden 1 und dem Verlierer nichts', () => {
    expect([leaguePoints(0, 0), leaguePoints(0, 1)]).toEqual([CLUB.points.win, CLUB.points.loss]);
    expect([leaguePoints(1, 0), leaguePoints(1, 1)]).toEqual([0, 3]);
    expect([leaguePoints('draw', 0), leaguePoints('draw', 1)]).toEqual([1, 1]);
  });
});

describe('Plätze im Club', () => {
  it('gibt gleichen Punkten denselben Platz und überspringt den nächsten', () => {
    expect(clubRanks([9, 6, 6, 3])).toEqual([1, 2, 2, 4]);
  });

  it('gibt ohne Punkte keinen Platz', () => {
    expect(clubRanks([3, 0, 0])).toEqual([1, null, null]);
    expect(clubRanks([])).toEqual([]);
  });
});
