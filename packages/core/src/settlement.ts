import { updateElo } from './elo';
import { countsForElo, scoreForSlot0, type GameState, type Slot } from './game';
import { streakBonus, updateStreak, xpForGame, type GameOutcome, type StreakState } from './progression';

/** Was die Abrechnung über einen Spieler wissen muss, gelesen beim Partie-Ende. */
export interface PlayerStanding {
  elo: number;
  streakDays: number;
  lastPlayedOn: string | null;
  /** Gelöschte Konten bekommen weder XP noch Serie, zählen aber für Elo und Partien. */
  deleted: boolean;
}

export interface XpAward {
  amount: number;
  reason: 'game' | 'streak';
}

export interface PlayerSettlement {
  /** Zählt immer als gespielte Partie, auch nach Aufgabe. */
  gamesPlayed: 1;
  xp: XpAward[];
  /** Neue Serie; `null` = unverändert (Aufgabe oder gelöschtes Konto). */
  streak: StreakState | null;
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
 * - die Serie zählt für jeden außer dem Aufgebenden, der Tagesbonus nur bei der ersten Partie des Tages,
 * - Elo ändert sich nur in Zufallspartien und nur, wenn beide Konten noch da sind.
 * `today` ist der Kalendertag des Partie-Endes in der Zeitzone der Instanz.
 */
export function settleGame(
  state: GameState,
  standings: [PlayerStanding | null, PlayerStanding | null],
  today: string,
): GameSettlement {
  if (state.status === 'active') throw new Error('Eine laufende Partie kann nicht abgerechnet werden');
  const forfeited = state.status === 'forfeited';

  const settle = (slot: Slot): PlayerSettlement | null => {
    const standing = standings[slot];
    if (!standing) return null;
    if (standing.deleted) return { gamesPlayed: 1, xp: [], streak: null };
    const outcome: GameOutcome = state.winner === 'draw' ? 'draw' : state.winner === slot ? 'win' : 'loss';
    const xp: XpAward[] = [{ amount: xpForGame(outcome, forfeited), reason: 'game' }];
    if (forfeited && state.forfeitedBy === slot) return { gamesPlayed: 1, xp: positive(xp), streak: null };
    const { firstOfDay, ...streak } = updateStreak({ streakDays: standing.streakDays, lastPlayedOn: standing.lastPlayedOn }, today);
    if (firstOfDay) xp.push({ amount: streakBonus(streak.streakDays), reason: 'streak' });
    return { gamesPlayed: 1, xp: positive(xp), streak };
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
