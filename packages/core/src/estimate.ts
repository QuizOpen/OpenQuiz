/**
 * Der Regler einer **Schätzfrage** (docs/fragetypen.md, „Schätzen“): linear von `min` bis `max` in Schritten von
 * `step`. Der richtige Wert liegt dazwischen, aber nicht regelmäßig in der Mitte; die Grenzen stehen mit der Frage
 * fest, damit beide Spieler denselben Regler sehen.
 */
export interface EstimateScale {
  min: number;
  max: number;
  step: number;
  /** Einheit hinter der Zahl („m“, „US-$“). `null` bei Jahreszahlen: Sie stehen ohne Tausendertrennung da. */
  unit: string | null;
}

/** Regler samt richtigem Wert; den sieht ein Spieler erst nach seiner Antwort. */
export interface Estimate extends EstimateScale {
  target: number;
}

/** Weniger Schritte wären kein Schätzen, mehr ließen sich auf einem Handy nicht mehr treffen. */
export const MIN_ESTIMATE_STEPS = 10;
export const MAX_ESTIMATE_STEPS = 1000;
export const MAX_ESTIMATE_UNIT = 30;
/** Größter Betrag eines Werts; darüber rechnen die Schritte des Reglers nicht mehr genau. */
const MAX_ESTIMATE_VALUE = 1e12;
/** Feinste Schrittweite, die Regler und Anzeige darstellen. */
const MAX_DECIMALS = 4;

/** Nachkommastellen eines Werts, höchstens vier. */
export function decimalsOf(value: number): number {
  for (let d = 0; d < MAX_DECIMALS; d++) {
    const scaled = value * 10 ** d;
    if (Math.abs(scaled - Math.round(scaled)) < 1e-6) return d;
  }
  return MAX_DECIMALS;
}

/** Nur die Angaben zum Regler, ohne den richtigen Wert. Einzeln gewählt, damit kein neues Feld vorab sichtbar wird. */
export function estimateScale({ min, max, step, unit }: EstimateScale): EstimateScale {
  return { min, max, step, unit };
}

/** Ob sich aus den Angaben ein bedienbarer Regler ergibt, auf dem der richtige Wert liegt. */
export function isValidEstimate({ target, min, max, step }: Estimate): boolean {
  if (![target, min, max, step].every((n) => Number.isFinite(n) && Math.abs(n) <= MAX_ESTIMATE_VALUE)) return false;
  if (step < 10 ** -MAX_DECIMALS || max <= min || target < min || target > max) return false;
  const steps = (max - min) / step;
  // `max` muss erreichbar sein, sonst endete der Regler vor der angezeigten Grenze.
  return Math.abs(steps - Math.round(steps)) < 1e-6 && steps >= MIN_ESTIMATE_STEPS && steps <= MAX_ESTIMATE_STEPS;
}

/** Der nächste Wert auf dem Regler: in den Grenzen und auf einem Schritt, ohne Rundungsreste. */
export function snapEstimate({ min, max, step }: EstimateScale, value: number): number {
  const steps = Math.round((Math.min(max, Math.max(min, value)) - min) / step);
  const decimals = Math.max(decimalsOf(min), decimalsOf(step));
  return Math.min(max, Number((min + steps * step).toFixed(decimals)));
}

/** Lage eines Werts auf dem Regler von 0 (unten) bis 1 (oben); außerhalb liegende Werte stehen am Rand. */
export function estimatePosition({ min, max }: EstimateScale, value: number): number {
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}
