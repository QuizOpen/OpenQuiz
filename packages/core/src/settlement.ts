import { updateElo } from './elo';
import { countsForElo, scoreForSlot0, type GameState, type Slot } from './game';
import { xpForGame, type GameOutcome } from './progression';

/** Was die Abrechnung über einen Spieler wissen muss, gelesen beim Partie-Ende. */
export interface PlayerStanding {
  elo: number;
  /** Gelöschte Konten bekommen kein XP, zählen aber für Elo und Partien. */
  deleted: boolean;
}

export interface XpAward {
  amount: number;
  reason: 'game';
}

export interface PlayerSettlement {
  /** Zählt immer als gespielte Partie, auch nach Aufgabe. */
  gamesPlayed: 1;
  xp: XpAward[];
}

export interface GameSettlement {
  /** `null` für einen Platz ohne Konto. */
  players: [PlayerSettlement | null, PlayerSettlement | null];
  /** Elo vorher und nachher; `null`, wenn die Partie nicht für Elo zählt. */
  elo: { before: [number, number]; after: [number, number] } | null;
}

/**
 * Alle Folgen einer beendeten Partie für Fortschritt und Spielstärke, rein berechnet:
 * - jeder Spieler bekommt XP nach Ergebnis; nach Aufgabe bekommt der Aufgebende keine,
 * - Elo ändert sich nur in Zufallspartien und nur, wenn beide Konten noch da sind.
 * Die Serie gehört nicht dazu: Sie zählt beim Antworten (`updateStreak`).
 */
export function settleGame(
  state: GameState,
  standings: [PlayerStanding | null, PlayerStanding | null],
): GameSettlement {
  if (state.status === 'active') throw new Error('Eine laufende Partie kann nicht abgerechnet werden');
  const forfeited = state.status === 'forfeited';

  const settle = (slot: Slot): PlayerSettlement | null => {
    const standing = standings[slot];
    if (!standing) return null;
    if (standing.deleted) return { gamesPlayed: 1, xp: [] };
    const outcome: GameOutcome = state.winner === 'draw' ? 'draw' : state.winner === slot ? 'win' : 'loss';
    const xp: XpAward[] = [{ amount: xpForGame(outcome, forfeited), reason: 'game' }];
    return { gamesPlayed: 1, xp: positive(xp) };
  };

  const score0 = scoreForSlot0(state);
  const [s0, s1] = standings;
  const elo =
    countsForElo(state) && score0 !== null && s0 && s1
      ? { before: [s0.elo, s1.elo] as [number, number], after: updateElo(s0.elo, s1.elo, score0) }
      : null;

  return { players: [settle(0), settle(1)], elo };
}

const positive = (xp: XpAward[]): XpAward[] => xp.filter((a) => a.amount > 0);
