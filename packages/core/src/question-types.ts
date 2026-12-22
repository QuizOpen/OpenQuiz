import type { DuelKind } from './duel';

/**
 * Fragetypen (Glossar), die eine Oberfläche darstellen kann. Jede Kategorie hat genau einen
 * (`categories.question_type`); angeboten wird sie nur, wenn beide Spieler ihn können (docs/fragetypen.md, „Alte Apps“).
 */

/** Nur Text mit vier Antworten. Den kann jede Oberfläche, auch eine, die nichts meldet. */
export const TEXT_QUESTION_TYPE = 'text';

/** Ein Bild mit vier Antworten (**Bildfrage**). */
export const IMAGE_QUESTION_TYPE = 'image';

/** **Zoomfrage** und **Schätzfrage**, die beiden **Duellfragen**. Die Schätzfrage zeigt noch keine Oberfläche an. */
export const ZOOM_QUESTION_TYPE = 'zoom';
export const ESTIMATE_QUESTION_TYPE = 'estimate';

/** Wie Fragen dieses Fragetyps im Duell verglichen werden; `undefined` bei Fragen, die für sich allein zählen. */
export function duelKindOf(type: string): DuelKind | undefined {
  if (type === ZOOM_QUESTION_TYPE) return 'zoom';
  return type === ESTIMATE_QUESTION_TYPE ? 'estimate' : undefined;
}

/** Vier Einträge sortieren (Kategorie „Reihenfolge“). */
export const ORDER_QUESTION_TYPE = 'order';

/** Was diese Fassung der Oberfläche darstellen kann. Wer einen neuen Fragetyp anzeigen lernt, trägt ihn hier ein. */
export const SUPPORTED_QUESTION_TYPES: readonly string[] = [TEXT_QUESTION_TYPE, IMAGE_QUESTION_TYPE, ORDER_QUESTION_TYPE, ZOOM_QUESTION_TYPE];

/** Hat jede Frage dieses Fragetyps ein Bild? Die anderen haben nie eines. */
export function questionTypeHasImage(type: string): boolean {
  return type === IMAGE_QUESTION_TYPE || type === ZOOM_QUESTION_TYPE;
}

/** Sortiert man die Einträge, statt einen zu wählen? Solche Fragen haben je Eintrag einen Wert, die anderen nie. */
export function questionTypeIsOrdering(type: string): boolean {
  return type === ORDER_QUESTION_TYPE;
}

/**
 * Query-Parameter, mit dem die Oberfläche bei jeder Anfrage ihre Fragetypen meldet. Kein eigener Header: Den lehnte
 * ein älterer selbst betriebener Server per CORS ab, und dort ginge die neue App gar nicht mehr.
 */
export const QUESTION_TYPES_PARAM = 'questionTypes';

/** Liest die Meldung einer Anfrage (`text,image`), sortiert. Ungültiges fällt weg, Text gilt immer. */
export function parseQuestionTypes(value: string | undefined): string[] {
  const reported = (value ?? '').split(',').filter((type) => /^[a-z][a-z_]{0,29}$/.test(type));
  return [...new Set([TEXT_QUESTION_TYPE, ...reported.slice(0, 20)])].sort();
}
