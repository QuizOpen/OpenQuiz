/**
 * Fragen der Kategorie „Reihenfolge“ (docs/fragetypen.md): vier Einträge sortieren, richtig nur, wenn alles stimmt.
 *
 * Die Fassung speichert ihre Einträge in der richtigen Folge. Eine Antwort ist die Folge, in die der Spieler die
 * gespeicherten Indizes gebracht hat, als eine Zahl: ihre Nummer unter allen 24 Folgen, lexikografisch gezählt.
 * So bleibt sie überall die eine Zahl wie bei vier Antworten (Zustand, Protokoll), und die richtige ist immer 0.
 */

export const ORDER_ENTRIES = 4;
/** So viele Folgen gibt es (4!). */
export const ORDERINGS = 24;

/** Nummer der Folge `order` (gespeicherte Indizes, der erste zuerst); -1, wenn sie nicht jeden genau einmal nennt. */
export function orderingRank(order: readonly number[]): number {
  if (order.length !== ORDER_ENTRIES) return -1;
  const rest = Array.from({ length: ORDER_ENTRIES }, (_, i) => i);
  let rank = 0;
  for (const entry of order) {
    const at = rest.indexOf(entry);
    if (at < 0) return -1;
    rank = rank * rest.length + at;
    rest.splice(at, 1);
  }
  return rank;
}

/** Umkehrung von `orderingRank`. */
export function orderingFromRank(rank: number): number[] {
  const rest = Array.from({ length: ORDER_ENTRIES }, (_, i) => i);
  const order: number[] = [];
  let left = rank;
  let block = ORDERINGS;
  while (rest.length) {
    block /= rest.length;
    order.push(rest.splice(Math.floor(left / block), 1)[0]!);
    left %= block;
  }
  return order;
}
