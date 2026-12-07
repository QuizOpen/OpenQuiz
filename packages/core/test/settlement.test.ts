import { describe, expect, it } from 'vitest';
import { XP, settleGame, updateElo, type GameState, type PlayerStanding } from '../src';

const standing = (over: Partial<PlayerStanding> = {}): PlayerStanding => ({
  elo: 1000,
  streakDays: 0,
  lastPlayedOn: null,
  deleted: false,
  ...over,
});

function ended(over: Partial<GameState>): GameState {
  return {
    id: 'g',
    players: ['a', 'b'],
    mode: 'friend',
    status: 'finished',
    rounds: [],
    lastActivityAt: 0,
    reminderSent: false,
    winner: 0,
    forfeitedBy: null,
    questionStartedAt: null,
    ...over,
  };
}

const TODAY = '2026-03-10';
const bonus = (days: number) => days * XP.streakBonusPerDay;

describe('Abrechnung einer Partie', () => {
  it('gibt XP nach Ergebnis plus Tagesbonus und zählt die Partie', () => {
    const s = settleGame(ended({ winner: 0 }), [standing(), standing()], TODAY);
    expect(s.players[0]).toEqual({
      gamesPlayed: 1,
      xp: [{ amount: XP.win, reason: 'game' }, { amount: bonus(1), reason: 'streak' }],
      streak: { streakDays: 1, lastPlayedOn: TODAY },
    });
    expect(s.players[1]!.xp[0]).toEqual({ amount: XP.loss, reason: 'game' });
    expect(s.elo).toBeNull();
  });

  it('gibt bei Remis beiden die Remis-XP', () => {
    const s = settleGame(ended({ winner: 'draw' }), [standing(), standing()], TODAY);
    expect(s.players.map((p) => p!.xp[0]!.amount)).toEqual([XP.draw, XP.draw]);
  });

  it('gibt den Tagesbonus nur bei der ersten Partie des Tages', () => {
    const s = settleGame(ended({}), [standing({ streakDays: 3, lastPlayedOn: TODAY }), standing()], TODAY);
    expect(s.players[0]!.xp).toEqual([{ amount: XP.win, reason: 'game' }]);
    expect(s.players[0]!.streak).toEqual({ streakDays: 3, lastPlayedOn: TODAY });
  });

  it('zählt die Serie am Folgetag hoch', () => {
    const s = settleGame(ended({}), [standing({ streakDays: 4, lastPlayedOn: '2026-03-09' }), standing()], TODAY);
    expect(s.players[0]!.streak).toEqual({ streakDays: 5, lastPlayedOn: TODAY });
    expect(s.players[0]!.xp[1]).toEqual({ amount: bonus(5), reason: 'streak' });
  });

  it('lässt den Aufgebenden ohne XP und Serie, der Verbleibende bekommt beides', () => {
    const s = settleGame(ended({ status: 'forfeited', winner: 1, forfeitedBy: 0 }), [standing(), standing()], TODAY);
    expect(s.players[0]).toEqual({ gamesPlayed: 1, xp: [], streak: null });
    expect(s.players[1]!.xp).toEqual([{ amount: XP.forfeitWin, reason: 'game' }, { amount: bonus(1), reason: 'streak' }]);
  });

  it('zählt gelöschte Konten als gespielt, ohne XP und Serie', () => {
    const s = settleGame(ended({}), [standing({ deleted: true }), null], TODAY);
    expect(s.players).toEqual([{ gamesPlayed: 1, xp: [], streak: null }, null]);
  });

  it('ändert Elo nur in Zufallspartien und nur mit beiden Konten', () => {
    const random = ended({ mode: 'random', winner: 0 });
    const s = settleGame(random, [standing({ elo: 1200 }), standing({ elo: 1000 })], TODAY);
    expect(s.elo).toEqual({ before: [1200, 1000], after: updateElo(1200, 1000, 1) });
    expect(settleGame(random, [standing(), null], TODAY).elo).toBeNull();
    expect(settleGame(ended({ mode: 'friend' }), [standing(), standing()], TODAY).elo).toBeNull();
  });

  it('rechnet keine laufende Partie ab', () => {
    expect(() => settleGame(ended({ status: 'active', winner: null }), [standing(), standing()], TODAY)).toThrow();
  });
});
