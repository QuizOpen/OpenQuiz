/**
 * Avatare: ein Comic-Tier mit Hintergrundfarbe und Zubehör.
 *
 * Gespeichert wird nur die eigene Wahl (`accounts.avatar`, Form `tier-farbe-zubehör`, z. B. `fuchs-3-1`).
 * Ohne Wahl leitet sich der Avatar fest aus der Konto-ID ab, damit jeder Spieler sofort einen hat.
 * Gezeichnet wird in der Oberfläche; hier stehen nur Katalog, Format und Ableitung.
 */

export const AVATAR_ANIMALS = [
  'katze',
  'fuchs',
  'baer',
  'frosch',
  'panda',
  'hase',
  'eule',
  'maus',
  'hund',
  'schwein',
  'loewe',
  'tiger',
  'koala',
  'pinguin',
  'waschbaer',
  'affe',
  'kueken',
  'igel',
  'kuh',
  'einhorn',
  'wolf',
  'faultier',
  'drache',
  'schaf',
  'alpaka',
  'axolotl',
  'capybara',
  'rotpanda',
  'otter',
  'robbe',
  'reh',
  'hamster',
  'elefant',
] as const;

export type AvatarAnimal = (typeof AVATAR_ANIMALS)[number];

/**
 * So viele Tiere vom Anfang der Liste kommen als abgeleiteter Avatar vor. Die Zahl bleibt fest: Sonst bekäme mit jedem
 * neuen Tier fast jeder ohne eigene Wahl einen anderen Avatar. Neue Tiere kommen ans Ende der Liste und sind nur wählbar.
 */
export const DEFAULT_ANIMAL_COUNT = 24;

/** Anzahl der Hintergrundfarben; die Farbwerte selbst legt die Oberfläche fest. */
export const AVATAR_COLOR_COUNT = 10;

/** Zubehör, `none` zuerst. */
export const AVATAR_EXTRAS = ['none', 'brille', 'fliege', 'partyhut', 'krone', 'bluete'] as const;

export type AvatarExtra = (typeof AVATAR_EXTRAS)[number];

export interface AvatarSpec {
  animal: AvatarAnimal;
  /** 0 bis `AVATAR_COLOR_COUNT - 1` */
  color: number;
  extra: AvatarExtra;
}

export function formatAvatar(spec: AvatarSpec): string {
  return `${spec.animal}-${spec.color}-${AVATAR_EXTRAS.indexOf(spec.extra)}`;
}

/** Liest eine gespeicherte Wahl; alles, was nicht exakt dem Format entspricht, ergibt `null`. */
export function parseAvatar(value: string | null | undefined): AvatarSpec | null {
  const m = value ? /^([a-z]+)-(\d)-(\d)$/.exec(value) : null;
  if (!m) return null;
  const animal = AVATAR_ANIMALS.find((a) => a === m[1]);
  const color = Number(m[2]);
  const extra = AVATAR_EXTRAS[Number(m[3])];
  if (!animal || color >= AVATAR_COLOR_COUNT || !extra) return null;
  return { animal, color, extra };
}

/** FNV-1a über die Zeichen; reicht, um IDs gleichmäßig zu verteilen. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Fester Avatar aus einer Konto-ID. Etwa die Hälfte bekommt kein Zubehör, damit es nicht überladen wirkt. */
export function defaultAvatar(seed: string): AvatarSpec {
  const h = hash(seed);
  const animal = AVATAR_ANIMALS[h % DEFAULT_ANIMAL_COUNT]!;
  const color = Math.floor(h / DEFAULT_ANIMAL_COUNT) % AVATAR_COLOR_COUNT;
  const roll = Math.floor(h / (DEFAULT_ANIMAL_COUNT * AVATAR_COLOR_COUNT)) % 10;
  const extra = roll < 5 ? 'none' : AVATAR_EXTRAS[roll - 4]!;
  return { animal, color, extra };
}

/** Der Avatar, den ein Spieler zeigt: eigene Wahl, sonst aus der ID abgeleitet. */
export function avatarOf(accountId: string, stored: string | null | undefined): AvatarSpec {
  return parseAvatar(stored) ?? defaultAvatar(accountId);
}
