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

export function validateNickname(raw: string, opts: { allowReserved?: boolean } = {}): string {
  const nickname = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (nickname.length < 3 || nickname.length > 24) {
    throw new AuthError('invalid_nickname', 'Der Spitzname muss 3 bis 24 Zeichen lang sein');
  }
  if (!/^[\p{L}\p{N}_ .-]+$/u.test(nickname)) {
    throw new AuthError('invalid_nickname', 'Erlaubt sind Buchstaben, Ziffern, Leerzeichen, Punkt, Bindestrich und Unterstrich');
  }
  if (!/[\p{L}]/u.test(nickname)) {
    throw new AuthError('invalid_nickname', 'Der Spitzname braucht mindestens einen Buchstaben');
  }
  const folded = normalizeForFilter(nickname);
  if (BLOCKED.some((word) => folded.includes(word))) {
    throw new AuthError('invalid_nickname', 'Dieser Spitzname ist nicht erlaubt');
  }
  if (!opts.allowReserved && RESERVED.some((word) => folded === word || folded.startsWith(word))) {
    throw new AuthError('invalid_nickname', 'Dieser Spitzname ist reserviert');
  }
  return nickname;
}
