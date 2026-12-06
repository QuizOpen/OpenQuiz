import { ELO_CONFIG } from './config';

/** Erwartete Siegwahrscheinlichkeit von A gegen B. */
export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
}

/**
 * Neue Wertungen nach einer Partie. `scoreA` ist 1 (A gewinnt), 0.5 (Remis)
 * oder 0 (A verliert). Die Summe beider Wertungen bleibt bis auf Rundung erhalten.
 */
export function updateElo(
  ratingA: number,
  ratingB: number,
  scoreA: 0 | 0.5 | 1,
  k: number = ELO_CONFIG.kFactor,
): [number, number] {
  const expectedA = expectedScore(ratingA, ratingB);
  const deltaA = Math.round(k * (scoreA - expectedA));
  return [ratingA + deltaA, ratingB - deltaA];
}
