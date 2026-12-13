/** Angaben zum Betreiber der Instanz für Impressum und Datenschutzerklärung. */
export interface Operator {
  name: string;
  street: string;
  city: string;
  /** Optional; leer, wenn kein Land angegeben ist. */
  country: string;
  email: string;
}

/**
 * Liest den Betreiber aus OPERATOR_NAME, OPERATOR_STREET, OPERATOR_CITY, OPERATOR_COUNTRY (optional) und OPERATOR_EMAIL.
 * Fehlt eine Pflichtangabe, gibt es keinen Betreiber (`null`): Die Seiten zeigen dann einen Hinweis statt halber Angaben.
 * Die Angaben stehen bewusst in der .env des Servers und nicht im Repository.
 */
export function operatorFromEnv(env: Record<string, string | undefined>): Operator | null {
  const get = (key: string) => env[key]?.trim() ?? '';
  const operator = {
    name: get('OPERATOR_NAME'),
    street: get('OPERATOR_STREET'),
    city: get('OPERATOR_CITY'),
    country: get('OPERATOR_COUNTRY'),
    email: get('OPERATOR_EMAIL'),
  };
  return operator.name && operator.street && operator.city && operator.email ? operator : null;
}
