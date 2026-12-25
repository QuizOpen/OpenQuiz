/**
 * Antippen bei Reihenfolge-Fragen: Wer antippt, bekommt die nächste Nummer; nochmal antippen nimmt sie zurück, die
 * späteren rücken auf. `picked` nennt die angezeigten Positionen in der gewählten Folge.
 */
export function togglePick(picked: readonly number[], position: number): number[] {
  return picked.includes(position) ? picked.filter((p) => p !== position) : [...picked, position];
}

export interface SolvedEntry {
  text: string;
  value: string;
  /** Platz (ab 1), auf den der Spieler den Eintrag gesetzt hat; `null` ohne Antwort. */
  mine: number | null;
}

/** Die Einträge in der richtigen Folge `order` (Indizes in `answers`), mit Wert und eigenem Platz. */
export function solvedEntries(
  answers: readonly string[],
  values: readonly string[],
  order: readonly number[],
  mine: readonly number[] | null,
): SolvedEntry[] {
  return order.map((i) => ({ text: answers[i]!, value: values[i]!, mine: mine ? mine.indexOf(i) + 1 : null }));
}

/** Haben beide Folgen dieselben Einträge an denselben Plätzen? */
export const sameOrder = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
