import { describe, expect, it } from 'vitest';
import { XP, settleGame, updateElo, type GameState, type PlayerStanding } from '../src';

const standing = (over: Partial<PlayerStanding> = {}): PlayerStanding => ({
  elo: 1000,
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

describe('Abrechnung einer Partie', () => {
  it('gibt XP nach Ergebnis und zählt die Partie', () => {
    const s = settleGame(ended({ winner: 0 }), [standing(), standing()]);
    expect(s.players[0]).toEqual({ gamesPlayed: 1, xp: [{ amount: XP.win, reason: 'game' }] });
    expect(s.players[1]).toEqual({ gamesPlayed: 1, xp: [{ amount: XP.loss, reason: 'game' }] });
    expect(s.elo).toEqual({ before: [1000, 1000], after: [1016, 984] });
  });

  it('gibt bei Remis beiden die Remis-XP', () => {
    const s = settleGame(ended({ winner: 'draw' }), [standing(), standing()]);
    expect(s.players.map((p) => p!.xp[0]!.amount)).toEqual([XP.draw, XP.draw]);
  });

  it('lässt den Aufgebenden ohne XP', () => {
    const s = settleGame(ended({ status: 'forfeited', winner: 1, forfeitedBy: 0 }), [standing(), standing()]);
    expect(s.players[0]).toEqual({ gamesPlayed: 1, xp: [] });
    expect(s.players[1]!.xp).toEqual([{ amount: XP.forfeitWin, reason: 'game' }]);
  });

  it('zählt gelöschte Konten als gespielt, ohne XP', () => {
    const s = settleGame(ended({}), [standing({ deleted: true }), null]);
    expect(s.players).toEqual([{ gamesPlayed: 1, xp: [] }, null]);
  });

  it('ändert Elo in jeder Partie, ob Zufall oder Freund, und nur mit beiden Konten', () => {
    for (const mode of ['random', 'friend'] as const) {
      const game = ended({ mode, winner: 0 });
      const s = settleGame(game, [standing({ elo: 1200 }), standing({ elo: 1000 })]);
      expect(s.elo, mode).toEqual({ before: [1200, 1000], after: updateElo(1200, 1000, 1) });
      expect(settleGame(game, [standing(), null]).elo, mode).toBeNull();
    }
  });

  it('rechnet keine laufende Partie ab', () => {
    expect(() => settleGame(ended({ status: 'active', winner: null }), [standing(), standing()])).toThrow();
  });
});
