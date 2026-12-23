/** Anzeige der **Schätzfragen** (docs/fragetypen.md): Zahlen mit Einheit und Abstände zum richtigen Wert. */
import { decimalsOf, snapEstimate, type EstimateScale } from '@openquiz/core';

/** Ein Wert mit seiner Einheit; ohne Einheit ist es eine Jahreszahl und bekommt keine Tausendertrennung. */
export function formatEstimate(value: number, scale: Pick<EstimateScale, 'unit' | 'step'>, lang: string): string {
  const number = value.toLocaleString(lang, {
    useGrouping: scale.unit !== null,
    // Sonst sprängen die Stellen beim Ziehen („2“, „2,1“).
    minimumFractionDigits: decimalsOf(scale.step),
    maximumFractionDigits: 4,
  });
  return scale.unit ? `${number} ${scale.unit}` : number;
}

/** Wie weit ein Tipp daneben liegt, ohne Rundungsreste. */
export function estimateOff(guess: number, target: number): number {
  return Number(Math.abs(guess - target).toFixed(4));
}

/** Wo der Regler steht, bevor jemand ihn bewegt. */
export function estimateStart(scale: EstimateScale): number {
  return snapEstimate(scale, (scale.min + scale.max) / 2);
}
