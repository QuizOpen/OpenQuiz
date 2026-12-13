import type { GameDetail } from './api';

/**
 * Abstand der Abfragen, während man auf den Gegner oder eine Einladung wartet. Anfangs kurz, damit ein
 * gerade spielender Gegner zügig erscheint; ändert sich nichts, wächst der Abstand bis `maxMs`. Ein Gegner
 * kann stundenlang nicht antworten, und ein offener Tab soll den Server in der Zeit nicht im Sekundentakt fragen.
 */
export const WAIT_POLL = { firstMs: 4000, factor: 1.5, maxMs: 30_000 } as const;

/** Wartezeit bis zur nächsten Abfrage nach `unchanged` Abfragen in Folge ohne Änderung. */
export function waitPollDelay(unchanged: number): number {
  return Math.min(WAIT_POLL.maxMs, Math.round(WAIT_POLL.firstMs * WAIT_POLL.factor ** Math.max(0, unchanged)));
}

/**
 * Wartet die Spielseite auf jemand anderen: auf den Beitritt zur Einladung oder auf den Zug des Gegners?
 * Nur dann fragt sie regelmäßig nach. Ist man selbst dran, ändert sich ohne eigenes Zutun nichts.
 */
export function awaitsOthers(detail: Pick<GameDetail, 'status' | 'view'> | null): boolean {
  if (!detail) return false;
  if (detail.status === 'waiting') return true;
  const view = detail.view;
  return detail.status === 'active' && !!view?.turn && view.turn.slot !== view.mySlot;
}
