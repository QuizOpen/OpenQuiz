/**
 * Balancing über die Fragenauswahl (docs/balancing.md): Jede Frage fällt nach der Trefferquote ihrer
 * aktuellen Fassung in ein Band, und jede Runde bekommt eine Frage aus jedem Band.
 */

export type Band = 'easy' | 'medium' | 'hard';

/** Die Bänder einer Runde, eine Frage je Band; die Reihenfolge im Spiel wird gemischt. */
export const ROUND_BANDS: readonly Band[] = ['easy', 'medium', 'hard'];

/** Angestrebte Trefferquote eines durchschnittlichen Spielers. */
export const TARGET_HIT_RATE = 2 / 3;

/** Grenzen der Bänder, per Konfiguration überschreibbar (Tabelle `settings`, Schlüssel `balancing`). */
export interface BalancingConfig {
  /** Trefferquote darüber: leicht. */
  easyAbove: number;
  /** Trefferquote darunter: schwer. */
  hardBelow: number;
}

export const DEFAULT_BALANCING_CONFIG: BalancingConfig = { easyAbove: 0.8, hardBelow: 0.55 };

/** Gegebene und richtige Antworten auf eine Fassung. */
export interface Tally {
  answers: number;
  correct: number;
}

/** Band einer Frage; unterhalb der Mindestmenge an Antworten (auch ganz neue Fassungen) ist sie mittel. */
export function bandOf(tally: Tally | undefined, minAnswers: number, config: BalancingConfig = DEFAULT_BALANCING_CONFIG): Band {
  if (!tally || tally.answers < minAnswers || tally.answers === 0) return 'medium';
  const rate = tally.correct / tally.answers;
  if (rate > config.easyAbove) return 'easy';
  if (rate < config.hardBelow) return 'hard';
  return 'medium';
}

/**
 * Wohin ein Platz ausweicht, wenn sein Band leer ist: zuerst Richtung 2/3, also leicht und schwer
 * nach mittel; mittel in das Band, dessen Grenze näher an 2/3 liegt.
 */
export function fallbackOrder(target: Band, config: BalancingConfig = DEFAULT_BALANCING_CONFIG): Band[] {
  if (target === 'easy') return ['easy', 'medium', 'hard'];
  if (target === 'hard') return ['hard', 'medium', 'easy'];
  return config.easyAbove - TARGET_HIT_RATE <= TARGET_HIT_RATE - config.hardBelow
    ? ['medium', 'easy', 'hard']
    : ['medium', 'hard', 'easy'];
}
