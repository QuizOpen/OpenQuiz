/** Zufallsquelle, die in Tests durch eine deterministische ersetzt wird. */
export type Rng = () => number;

/** Kleiner deterministischer Zufallsgenerator (mulberry32) für Tests und Seeds. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates, ohne die Eingabe zu verändern. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

/** FNV-1a: schneller, stabiler 32-Bit-Hash für Zeichenketten (nicht kryptografisch). */
function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Reihenfolge, in der die Antworten angezeigt werden: `order[anzeigePosition] = gespeicherter Index`.
 * Gleicher Schlüssel ergibt immer dieselbe Reihenfolge (z. B. nach einem Neuladen der Seite).
 */
export function answerOrder(key: string, count = 4): number[] {
  return shuffle(
    Array.from({ length: count }, (_, i) => i),
    seededRng(hashString(key)),
  );
}
