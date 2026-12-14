import { AuthError } from './errors';

const ANIMALS = [
  'Fuchs', 'Luchs', 'Dachs', 'Igel', 'Otter', 'Biber', 'Falke', 'Adler', 'Uhu', 'Rabe',
  'Wolf', 'Bär', 'Hase', 'Hirsch', 'Elch', 'Marder', 'Specht', 'Kranich', 'Storch', 'Pinguin',
  'Delfin', 'Seehund', 'Wal', 'Panda', 'Koala', 'Tiger', 'Puma', 'Gecko', 'Molch', 'Kauz',
];

/** Automatischer Gast-Spitzname wie „Fuchs42". */
export function generateGuestNickname(rng: () => number = Math.random): string {
  const animal = ANIMALS[Math.floor(rng() * ANIMALS.length)]!;
  const number = Math.floor(rng() * 900) + 10; // 10..909
  return `${animal}${number}`;
}

/** Reservierte Namen, die nach Autorität klingen. */
const RESERVED = ['admin', 'administrator', 'moderator', 'openquiz', 'system', 'support', 'reviewer'];

/** Kleine Startliste unerwünschter Wörter; der Filter ist bewusst grob und erweiterbar. */
const BLOCKED = [
  'arsch', 'fick', 'scheiss', 'hure', 'nazi', 'hitler', 'wichser', 'fotze', 'schlampe', 'hurensohn',
  'fuck', 'shit', 'bitch', 'cunt', 'nigg', 'faggot', 'whore', 'rape',
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };

/** Bringt einen Namen in eine Form, in der Umgehungstricks (Leetspeak, Trenner) verschwinden. */
function normalizeForFilter(name: string): string {
  return name
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[0134578@$]/g, (c) => LEET[c] ?? c)
    .replace(/[^a-z]/g, '');
}

export type NameProblem = 'length' | 'characters' | 'letter' | 'blocked' | 'reserved';

/** Regeln für frei gewählte, für andere sichtbare Namen (Spitznamen und Clubnamen). */
export function checkName(raw: string, opts: { allowReserved?: boolean } = {}): { name: string; problem: NameProblem | null } {
  const name = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  const result = (problem: NameProblem | null) => ({ name, problem });
  if (name.length < 3 || name.length > 24) return result('length');
  if (!/^[\p{L}\p{N}_ .-]+$/u.test(name)) return result('characters');
  if (!/[\p{L}]/u.test(name)) return result('letter');
  const folded = normalizeForFilter(name);
  if (BLOCKED.some((word) => folded.includes(word))) return result('blocked');
  if (!opts.allowReserved && RESERVED.some((word) => folded === word || folded.startsWith(word))) return result('reserved');
  return result(null);
}

const NICKNAME_MESSAGES = {
  length: 'Der Spitzname muss 3 bis 24 Zeichen lang sein',
  characters: 'Erlaubt sind Buchstaben, Ziffern, Leerzeichen, Punkt, Bindestrich und Unterstrich',
  letter: 'Der Spitzname braucht mindestens einen Buchstaben',
  blocked: 'Dieser Spitzname ist nicht erlaubt',
  reserved: 'Dieser Spitzname ist reserviert',
} as const satisfies Record<NameProblem, string>;

export function validateNickname(raw: string, opts: { allowReserved?: boolean } = {}): string {
  const { name, problem } = checkName(raw, opts);
  if (problem) throw new AuthError('invalid_nickname', NICKNAME_MESSAGES[problem]);
  return name;
}
