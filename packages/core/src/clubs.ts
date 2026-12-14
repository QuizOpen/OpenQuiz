/** Regeln der Clubs: Grenzen und Wertung (docs/clubs.md). Rein rechnerisch, ohne Datenbank. */

import type { Slot } from './game';

export const CLUB = {
  maxMembers: 30,
  /** So vielen Clubs kann ein Spieler angehören. */
  maxPerAccount: 10,
  /** So viele Partien zwischen zwei Mitgliedern zählen je Club und Woche. */
  countedPerPairPerWeek: 3,
  points: { win: 3, draw: 1, loss: 0 },
} as const;

/** Ligapunkte eines Spielers für eine beendete Partie. */
export function leaguePoints(winner: Slot | 'draw', slot: Slot): number {
  if (winner === 'draw') return CLUB.points.draw;
  return winner === slot ? CLUB.points.win : CLUB.points.loss;
}

/**
 * Plätze zu absteigend sortierten Punktzahlen: Gleiche Punktzahl heißt gleicher Platz,
 * wer keine Punkte hat, hat keinen (`null`).
 */
export function clubRanks(points: number[]): (number | null)[] {
  return points.map((p) => (p > 0 ? points.indexOf(p) + 1 : null));
}
