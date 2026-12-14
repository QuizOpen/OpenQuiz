/**
 * Avatare: ein Comic-Tier mit Hintergrundfarbe und Zubehör.
 *
 * Gespeichert wird nur die eigene Wahl (`accounts.avatar`, Form `tier-farbe-zubehör`, z. B. `fuchs-3-1`,
 * mit Rahmen `tier-farbe-zubehör-rahmen`).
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

/** Zubehör, `none` zuerst. Gespeichert wird die Position, neue Teile kommen ans Ende. */
export const AVATAR_EXTRAS = ['none', 'brille', 'fliege', 'partyhut', 'krone', 'bluete', 'sonnenbrille', 'schal', 'kopfhoerer'] as const;

/** So viele Teile vom Anfang der Liste lost der abgeleitete Avatar aus; freigeschaltete Teile darunter trägt er nicht. */
const DEFAULT_EXTRA_COUNT = 6;

export type AvatarExtra = (typeof AVATAR_EXTRAS)[number];

/** Schmuck um den Avatar, `none` zuerst. */
export const AVATAR_FRAMES = ['none', 'punkte', 'lorbeer', 'strahlen'] as const;

export type AvatarFrame = (typeof AVATAR_FRAMES)[number];

export interface AvatarSpec {
  animal: AvatarAnimal;
  /** 0 bis `AVATAR_COLOR_COUNT - 1` */
  color: number;
  extra: AvatarExtra;
  frame: AvatarFrame;
}

/** Ein Teil, das erst ab einem Level wählbar ist. */
export type Unlock = { level: number } & ({ extra: AvatarExtra } | { frame: AvatarFrame });

/** Nach Level aufsteigend. Alles andere ist von Anfang an frei. */
export const UNLOCKS: readonly Unlock[] = [
  { level: 2, extra: 'partyhut' },
  { level: 3, extra: 'sonnenbrille' },
  { level: 5, extra: 'schal' },
  { level: 8, extra: 'kopfhoerer' },
  { level: 10, frame: 'punkte' },
  { level: 12, extra: 'krone' },
  { level: 15, frame: 'lorbeer' },
  { level: 20, frame: 'strahlen' },
];

/** Ab welchem Level diese Wahl möglich ist. */
export function requiredLevel(spec: AvatarSpec): number {
  return Math.max(1, ...UNLOCKS.filter((u) => ('extra' in u ? u.extra === spec.extra : u.frame === spec.frame)).map((u) => u.level));
}

/** Was nach Level `from` bis einschließlich `to` dazugekommen ist. */
export const unlocksBetween = (from: number, to: number): Unlock[] => UNLOCKS.filter((u) => u.level > from && u.level <= to);

/** Das nächste Teil oberhalb von `level`, oder `null`, wenn alles freigeschaltet ist. */
export const nextUnlock = (level: number): Unlock | null => UNLOCKS.find((u) => u.level > level) ?? null;

export function formatAvatar(spec: AvatarSpec): string {
  const frame = spec.frame === 'none' ? '' : `-${AVATAR_FRAMES.indexOf(spec.frame)}`;
  return `${spec.animal}-${spec.color}-${AVATAR_EXTRAS.indexOf(spec.extra)}${frame}`;
}

/** Liest eine gespeicherte Wahl; alles, was nicht exakt dem Format entspricht, ergibt `null`. */
export function parseAvatar(value: string | null | undefined): AvatarSpec | null {
  const m = value ? /^([a-z]+)-(\d)-(\d)(?:-([1-9]))?$/.exec(value) : null;
  if (!m) return null;
  const animal = AVATAR_ANIMALS.find((a) => a === m[1]);
  const color = Number(m[2]);
  const extra = AVATAR_EXTRAS[Number(m[3])];
  const frame = AVATAR_FRAMES[Number(m[4] ?? 0)];
  if (!animal || color >= AVATAR_COLOR_COUNT || !extra || !frame) return null;
  return { animal, color, extra, frame };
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
  const rolled = roll < 5 ? 'none' : AVATAR_EXTRAS.slice(0, DEFAULT_EXTRA_COUNT)[roll - 4]!;
  // Die Lose bleiben, wie sie sind, damit sich kein anderer abgeleiteter Avatar ändert.
  const plain: AvatarSpec = { animal, color, extra: rolled, frame: 'none' };
  return requiredLevel(plain) > 1 ? { ...plain, extra: 'none' } : plain;
}

/** Der Avatar, den ein Spieler zeigt: eigene Wahl, sonst aus der ID abgeleitet. */
export function avatarOf(accountId: string, stored: string | null | undefined): AvatarSpec {
  return parseAvatar(stored) ?? defaultAvatar(accountId);
}
