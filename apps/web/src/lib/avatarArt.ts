/**
 * Zeichnet Avatare als SVG (Comic-Tiere mit dunkler Kontur), Koordinaten in einem 100×100-Feld.
 * Eingaben kommen nur aus dem festen Katalog in `@openquiz/core` (`parseAvatar` lehnt alles andere ab),
 * deshalb darf das Ergebnis als Markup eingesetzt werden.
 */
import type { AvatarAnimal, AvatarExtra, AvatarFrame, AvatarSpec } from '@openquiz/core';

const D = '#2C2C2A';
const OL = `stroke="${D}" stroke-width="2.5" stroke-linejoin="round"`;
const PINK = '#F4C0D1';
const ROSE = '#D4537E';
const CREAM = '#FAEEDA';
const WHITE = '#FFFFFF';

/** Hintergrundfarben, Index = `AvatarSpec.color`. */
export const AVATAR_BACKGROUNDS = ['#CECBF6', '#9FE1CB', '#F5C4B3', '#F4C0D1', '#B5D4F4', '#C0DD97', '#FAC775', '#D3D1C7', '#F7C1C1', '#85B7EB'];

export const ANIMAL_NAMES: Record<AvatarAnimal, { de: string; en: string }> = {
  katze: { de: 'Katze', en: 'Cat' },
  fuchs: { de: 'Fuchs', en: 'Fox' },
  baer: { de: 'Bär', en: 'Bear' },
  frosch: { de: 'Frosch', en: 'Frog' },
  panda: { de: 'Panda', en: 'Panda' },
  hase: { de: 'Hase', en: 'Rabbit' },
  eule: { de: 'Eule', en: 'Owl' },
  maus: { de: 'Maus', en: 'Mouse' },
  hund: { de: 'Hund', en: 'Dog' },
  schwein: { de: 'Schwein', en: 'Pig' },
  loewe: { de: 'Löwe', en: 'Lion' },
  tiger: { de: 'Tiger', en: 'Tiger' },
  koala: { de: 'Koala', en: 'Koala' },
  pinguin: { de: 'Pinguin', en: 'Penguin' },
  waschbaer: { de: 'Waschbär', en: 'Raccoon' },
  affe: { de: 'Affe', en: 'Monkey' },
  kueken: { de: 'Küken', en: 'Chick' },
  igel: { de: 'Igel', en: 'Hedgehog' },
  kuh: { de: 'Kuh', en: 'Cow' },
  einhorn: { de: 'Einhorn', en: 'Unicorn' },
  wolf: { de: 'Wolf', en: 'Wolf' },
  faultier: { de: 'Faultier', en: 'Sloth' },
  drache: { de: 'Drache', en: 'Dragon' },
  schaf: { de: 'Schaf', en: 'Sheep' },
  alpaka: { de: 'Alpaka', en: 'Alpaca' },
  axolotl: { de: 'Axolotl', en: 'Axolotl' },
  capybara: { de: 'Capybara', en: 'Capybara' },
  rotpanda: { de: 'Roter Panda', en: 'Red panda' },
  otter: { de: 'Otter', en: 'Otter' },
  robbe: { de: 'Robbe', en: 'Seal' },
  reh: { de: 'Reh', en: 'Deer' },
  hamster: { de: 'Hamster', en: 'Hamster' },
  elefant: { de: 'Elefant', en: 'Elephant' },
};

export const EXTRA_NAMES: Record<AvatarExtra, { de: string; en: string }> = {
  none: { de: 'Ohne', en: 'None' },
  brille: { de: 'Brille', en: 'Glasses' },
  fliege: { de: 'Fliege', en: 'Bow tie' },
  partyhut: { de: 'Partyhut', en: 'Party hat' },
  krone: { de: 'Krone', en: 'Crown' },
  bluete: { de: 'Blüte', en: 'Flower' },
  sonnenbrille: { de: 'Sonnenbrille', en: 'Sunglasses' },
  schal: { de: 'Schal', en: 'Scarf' },
  kopfhoerer: { de: 'Kopfhörer', en: 'Headphones' },
};

export const FRAME_NAMES: Record<AvatarFrame, { de: string; en: string }> = {
  none: { de: 'Ohne', en: 'None' },
  punkte: { de: 'Punkte', en: 'Dots' },
  lorbeer: { de: 'Lorbeer', en: 'Laurel' },
  strahlen: { de: 'Strahlen', en: 'Rays' },
};

/** Ein gezeichnetes Tier und wo Augen und Scheitel liegen (für Brille und Hüte). */
interface Art {
  svg: string;
  eyeY: number;
  eyeDx: number;
  top: number;
}

const head = (fill: string, cy = 58, rx = 30, ry = 27) => `<ellipse cx="50" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${OL}/>`;
const circle = (x: number, y: number, r: number, fill: string, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const ellipse = (x: number, y: number, rx: number, ry: number, fill: string, extra = '') =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const poly = (points: string, fill: string, extra = OL) => `<polygon points="${points}" fill="${fill}" ${extra}/>`;
const line = (d: string, color = D, width = 2) => `<path d="${d}" stroke="${color}" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Beide Seiten: `side(x)` zeichnet links, gespiegelt rechts. */
const pair = (side: (sx: (x: number) => number, s: 1 | -1) => string) => side((x) => x, 1) + side((x) => 100 - x, -1);

function eyes(y: number, dx: number, r = 4.5, fill = D, shine = WHITE): string {
  return pair((x) => circle(x(50 - dx), y, r, fill) + circle(x(50 - dx) + 1.3, y - 1.7, r * 0.36, shine));
}
const cheeks = (y = 67, dx = 20) => pair((x) => circle(x(50 - dx), y, 4.5, '#ED93B1', 'opacity=".55"'));
const smile = (y = 72, w = 5) => line(`M${50 - w} ${y} Q50 ${y + 4.5} ${50 + w} ${y}`);
const mouthT = (y: number) => line(`M50 ${y} V${y + 3.5} M45 ${y + 4} Q50 ${y + 8} 55 ${y + 4}`);
const whiskers = (y: number) => pair((x) => line(`M${x(32)} ${y} L${x(16)} ${y - 3} M${x(32)} ${y + 4} L${x(16)} ${y + 6}`, D, 1.5));

/** Wolkige Form aus Kreisen mit einer Außenkontur (erst dick in Konturfarbe, dann die Füllung darüber). */
function blob(circles: [number, number, number][], fill: string): string {
  return circles.map(([x, y, r]) => circle(x, y, r, D, `stroke="${D}" stroke-width="5"`)).join('') + circles.map(([x, y, r]) => circle(x, y, r, fill)).join('');
}
function ring(cx: number, cy: number, radius: number, count: number, r: number, from = 0, to = 360): [number, number, number][] {
  const step = (to - from) / count;
  return Array.from({ length: count }, (_, i) => {
    const a = ((from + step * (i + 0.5)) * Math.PI) / 180;
    return [Math.round((cx + radius * Math.cos(a)) * 10) / 10, Math.round((cy + radius * Math.sin(a)) * 10) / 10, r];
  });
}

const ANIMALS: Record<AvatarAnimal, () => Art> = {
  katze: () => ({
    svg:
      pair((x) => poly(`${x(24)},44 ${x(22)},14 ${x(46)},32`, '#F0997B') + poly(`${x(27)},38 ${x(26)},22 ${x(39)},32`, PINK, '')) +
      head('#F0997B') +
      eyes(55, 11) +
      poly('46,63 54,63 50,67', ROSE, `stroke="${D}" stroke-width="1.5" stroke-linejoin="round"`) +
      line('M44 70 Q47 73 50 70 Q53 73 56 70') +
      whiskers(64) +
      cheeks(),
    eyeY: 55,
    eyeDx: 11,
    top: 31,
  }),
  fuchs: () => ({
    svg:
      pair((x) => poly(`${x(22)},46 ${x(24)},8 ${x(46)},30`, '#D85A30') + poly(`${x(26)},38 ${x(26)},18 ${x(37)},30`, '#712B13', '')) +
      head('#D85A30', 58, 31, 26) +
      `<path d="M21 60 Q34 84 50 80 Q66 84 79 60 Q66 70 50 68 Q34 70 21 60Z" fill="${WHITE}"/>` +
      eyes(54, 12) +
      ellipse(50, 70, 4, 3, D) +
      smile(74, 4),
    eyeY: 54,
    eyeDx: 12,
    top: 32,
  }),
  baer: () => ({
    svg:
      pair((x) => circle(x(27), 34, 11, '#BA7517', OL) + circle(x(27), 34, 6, '#FAC775')) +
      head('#BA7517') +
      eyes(54, 11) +
      ellipse(50, 68, 12, 9, CREAM, `stroke="${D}" stroke-width="1.5"`) +
      ellipse(50, 64, 5, 3.5, D) +
      mouthT(67),
    eyeY: 54,
    eyeDx: 11,
    top: 31,
  }),
  frosch: () => ({
    svg:
      pair((x) => circle(x(33), 36, 13, '#97C459', OL)) +
      head('#97C459', 62, 34, 23) +
      pair((x) => circle(x(33), 35, 8, WHITE) + circle(x(33) + 1, 36, 4.5, D) + circle(x(33) + 2.2, 34.3, 1.6, WHITE)) +
      circle(46, 58, 1.3, D) +
      circle(54, 58, 1.3, D) +
      line('M30 66 Q50 80 70 66', D, 2.5) +
      cheeks(70, 22),
    eyeY: 35,
    eyeDx: 17,
    top: 22,
  }),
  panda: () => ({
    svg:
      pair((x) => circle(x(27), 33, 11, D, OL)) +
      head(WHITE) +
      pair((x, s) => ellipse(x(39), 56, 8, 10, D, `transform="rotate(${-25 * s} ${x(39)} 56)"`)) +
      eyes(55, 10, 3.6, WHITE, D) +
      ellipse(50, 66, 4.5, 3, D) +
      smile(71) +
      cheeks(68, 21),
    eyeY: 55,
    eyeDx: 10,
    top: 31,
  }),
  hase: () => ({
    svg:
      pair((x, s) => ellipse(x(38), 22, 8, 20, '#F1EFE8', `${OL} transform="rotate(${-8 * s} ${x(38)} 22)"`) + ellipse(x(38), 24, 3.5, 13, PINK, `transform="rotate(${-8 * s} ${x(38)} 24)"`)) +
      head('#F1EFE8', 60, 28, 25) +
      eyes(57, 10) +
      ellipse(50, 66, 3.5, 2.5, ROSE) +
      line('M50 68 V71 M46 71 Q50 74 54 71') +
      `<rect x="47" y="72" width="6" height="5" rx="1" fill="${WHITE}" stroke="${D}" stroke-width="1.2"/>` +
      line('M50 72 V77', D, 1) +
      cheeks(67, 18),
    eyeY: 57,
    eyeDx: 10,
    top: 35,
  }),
  eule: () => ({
    svg:
      pair((x) => poly(`${x(22)},40 ${x(18)},14 ${x(40)},30`, '#888780')) +
      head('#888780', 57, 32, 29) +
      pair((x) => circle(x(38), 55, 12, '#F1EFE8', `stroke="${D}" stroke-width="1.5"`)) +
      eyes(55, 12, 5.5) +
      poly('46,63 54,63 50,72', '#EF9F27', `stroke="${D}" stroke-width="1.5" stroke-linejoin="round"`) +
      line('M40 77 L42 80 L44 77 M48 80 L50 83 L52 80 M56 77 L58 80 L60 77', '#5F5E5A', 1.5),
    eyeY: 55,
    eyeDx: 12,
    top: 28,
  }),
  maus: () => ({
    svg:
      pair((x) => circle(x(24), 32, 16, '#B4B2A9', OL) + circle(x(24), 32, 10, PINK)) +
      head('#B4B2A9', 60, 28, 25) +
      eyes(56, 10) +
      circle(50, 67, 3.5, ROSE, `stroke="${D}" stroke-width="1.2"`) +
      whiskers(66) +
      smile(73, 4),
    eyeY: 56,
    eyeDx: 10,
    top: 35,
  }),
  hund: () => ({
    svg:
      head('#E0A96D') +
      pair((x, s) => ellipse(x(23), 52, 9, 18, '#854F0B', `${OL} transform="rotate(${18 * s} ${x(23)} 52)"`)) +
      ellipse(62, 53, 8, 7, '#C98A4B') +
      eyes(54, 11) +
      ellipse(50, 68, 12, 9, CREAM) +
      ellipse(50, 64, 5, 3.5, D) +
      ellipse(50, 75, 3, 4, '#ED93B1', `stroke="${D}" stroke-width="1.2"`) +
      mouthT(67),
    eyeY: 54,
    eyeDx: 11,
    top: 31,
  }),
  schwein: () => ({
    svg:
      pair((x) => poly(`${x(24)},42 ${x(24)},18 ${x(42)},30`, '#F4C0D1')) +
      head('#F4C0D1') +
      eyes(53, 12) +
      ellipse(50, 66, 11, 8, '#ED93B1', `stroke="${D}" stroke-width="2"`) +
      ellipse(46, 66, 2, 3, '#993556') +
      ellipse(54, 66, 2, 3, '#993556') +
      smile(76, 4) +
      cheeks(68, 22),
    eyeY: 53,
    eyeDx: 12,
    top: 31,
  }),
  loewe: () => ({
    svg:
      blob([[50, 57, 30], ...ring(50, 57, 30, 12, 11)], '#BA7517') +
      pair((x) => circle(x(31), 37, 7, '#FAC775', OL)) +
      head('#FAC775', 59, 25, 23) +
      eyes(56, 10) +
      ellipse(50, 68, 9, 7, CREAM) +
      poly('46,63 54,63 50,67', D, `stroke="${D}" stroke-width="1.5" stroke-linejoin="round"`) +
      mouthT(67),
    eyeY: 56,
    eyeDx: 10,
    top: 36,
  }),
  tiger: () => ({
    svg:
      pair((x) => circle(x(27), 34, 10, '#EF9F27', OL) + circle(x(27), 34, 5, CREAM)) +
      head('#EF9F27') +
      line('M50 32 V40 M42 33 L44 40 M58 33 L56 40', D, 3) +
      pair((x) => line(`M${x(21)} 54 L${x(29)} 56 M${x(20)} 62 L${x(28)} 62`, D, 3)) +
      ellipse(50, 69, 13, 9, WHITE) +
      eyes(53, 11) +
      poly('46,63 54,63 50,67', ROSE, `stroke="${D}" stroke-width="1.5" stroke-linejoin="round"`) +
      mouthT(67),
    eyeY: 53,
    eyeDx: 11,
    top: 31,
  }),
  koala: () => ({
    svg:
      pair((x) => circle(x(22), 38, 15, '#B4B2A9', OL) + circle(x(22), 38, 9, '#F1EFE8')) +
      head('#B4B2A9', 60, 29, 25) +
      eyes(55, 12) +
      ellipse(50, 65, 7, 9, D) +
      ellipse(48, 61, 2, 3, '#5F5E5A') +
      smile(77, 4),
    eyeY: 55,
    eyeDx: 12,
    top: 35,
  }),
  pinguin: () => ({
    svg:
      head('#444441', 57, 31, 29) +
      `<path d="M50 44 C40 34 22 42 24 60 C26 78 40 84 50 84 C60 84 74 78 76 60 C78 42 60 34 50 44Z" fill="${WHITE}"/>` +
      eyes(55, 10) +
      poly('44,63 56,63 50,71', '#EF9F27', `stroke="${D}" stroke-width="1.5" stroke-linejoin="round"`) +
      cheeks(68, 19),
    eyeY: 55,
    eyeDx: 10,
    top: 28,
  }),
  waschbaer: () => ({
    svg:
      pair((x) => poly(`${x(24)},44 ${x(26)},18 ${x(44)},32`, '#888780') + poly(`${x(28)},38 ${x(28)},25 ${x(38)},32`, '#444441', '')) +
      head('#888780') +
      ellipse(50, 68, 16, 12, '#F1EFE8') +
      `<path d="M22 54 Q36 44 50 52 Q64 44 78 54 Q72 64 62 60 Q50 57 38 60 Q28 64 22 54Z" fill="${D}"/>` +
      eyes(54, 11, 4, WHITE, D) +
      ellipse(50, 66, 4, 3, D) +
      smile(71, 4),
    eyeY: 54,
    eyeDx: 11,
    top: 31,
  }),
  affe: () => ({
    svg:
      pair((x) => circle(x(21), 56, 10, '#993C1D', OL) + circle(x(21), 56, 6, '#F5C4B3')) +
      head('#993C1D', 57, 29, 28) +
      poly('44,32 47,23 50,30 53,22 56,32', '#993C1D', `stroke="${D}" stroke-width="2" stroke-linejoin="round"`) +
      `<path d="M50 48 C44 38 26 42 28 58 C29 74 40 82 50 82 C60 82 71 74 72 58 C74 42 56 38 50 48Z" fill="#F5C4B3"/>` +
      eyes(56, 9) +
      circle(47, 66, 1.5, D) +
      circle(53, 66, 1.5, D) +
      line('M40 71 Q50 79 60 71'),
    eyeY: 56,
    eyeDx: 9,
    top: 29,
  }),
  kueken: () => ({
    svg:
      head('#F9D649', 57, 31, 30) +
      poly('45,29 47,17 50,27 54,16 55,29', '#F9D649', `stroke="${D}" stroke-width="2" stroke-linejoin="round"`) +
      eyes(55, 11) +
      poly('43,62 57,62 50,70', '#EF9F27', `stroke="${D}" stroke-width="1.5" stroke-linejoin="round"`) +
      cheeks(67, 20),
    eyeY: 55,
    eyeDx: 11,
    top: 27,
  }),
  igel: () => {
    const spikes = Array.from({ length: 23 }, (_, i) => {
      const a = ((150 + i * 10) * Math.PI) / 180;
      const r = i % 2 === 0 ? 30 : 42;
      return `${Math.round(50 + r * Math.cos(a))},${Math.round(60 + r * Math.sin(a))}`;
    }).join(' ');
    return {
      svg:
        poly(spikes, '#854F0B') +
        head(CREAM, 61, 28, 24) +
        `<path d="M22 56 Q28 32 50 34 Q72 32 78 56 Q64 46 50 48 Q36 46 22 56Z" fill="#854F0B" stroke="${D}" stroke-width="2" stroke-linejoin="round"/>` +
        eyes(58, 10) +
        circle(50, 68, 4, D) +
        smile(74, 4) +
        cheeks(69, 19),
      eyeY: 58,
      eyeDx: 10,
      top: 22,
    };
  },
  kuh: () => ({
    svg:
      pair((x) => poly(`${x(31)},32 ${x(26)},14 ${x(38)},27`, CREAM)) +
      pair((x, s) => ellipse(x(20), 47, 10, 5, WHITE, `${OL} transform="rotate(${-20 * s} ${x(20)} 47)"`)) +
      head(WHITE, 57, 28, 27) +
      ellipse(37, 40, 8, 6, D) +
      ellipse(67, 47, 5, 4, D) +
      eyes(54, 11) +
      ellipse(50, 72, 15, 10, PINK, `stroke="${D}" stroke-width="2"`) +
      ellipse(44, 72, 2, 2.5, '#993556') +
      ellipse(56, 72, 2, 2.5, '#993556'),
    eyeY: 54,
    eyeDx: 11,
    top: 30,
  }),
  einhorn: () => ({
    svg:
      `<path d="M30 36 Q10 52 22 80 Q28 64 31 56Z" fill="#ED93B1" stroke="${D}" stroke-width="2" stroke-linejoin="round"/>` +
      pair((x) => poly(`${x(30)},40 ${x(30)},20 ${x(42)},31`, WHITE)) +
      head(WHITE) +
      poly('44,34 56,34 50,7', '#FAC775') +
      line('M46 27 L54 25 M47.5 19 L53 17.5', D, 1.5) +
      `<path d="M50 32 Q38 30 33 42 Q41 38 45 43 Q47 36 50 32Z" fill="#AFA9EC" stroke="${D}" stroke-width="2" stroke-linejoin="round"/>` +
      eyes(56, 11) +
      ellipse(50, 72, 12, 8, PINK) +
      circle(46, 71, 1.3, D) +
      circle(54, 71, 1.3, D) +
      cheeks(67, 21),
    eyeY: 56,
    eyeDx: 11,
    top: 31,
  }),
  wolf: () => ({
    svg:
      pair((x) => poly(`${x(22)},46 ${x(22)},10 ${x(44)},30`, '#5F5E5A') + poly(`${x(26)},38 ${x(26)},20 ${x(37)},30`, '#D3D1C7', '')) +
      head('#888780') +
      `<path d="M20 60 Q34 88 50 84 Q66 88 80 60 Q66 66 58 64 L50 71 L42 64 Q34 66 20 60Z" fill="#F1EFE8"/>` +
      pair((x) => circle(x(38), 54, 5, '#EF9F27') + circle(x(38), 54, 2.6, D) + circle(x(38) + 1.2, 52.6, 1.1, WHITE)) +
      ellipse(50, 68, 5, 3.5, D) +
      smile(74, 4),
    eyeY: 54,
    eyeDx: 12,
    top: 32,
  }),
  faultier: () => ({
    svg:
      head('#C2A27E', 58, 31, 27) +
      ellipse(50, 61, 23, 19, CREAM) +
      pair((x, s) => ellipse(x(39), 56, 9, 5, '#633806', `transform="rotate(${15 * s} ${x(39)} 56)"`)) +
      eyes(56, 11, 3.4, WHITE, D) +
      pair((x) => circle(x(39), 56, 2, D)) +
      ellipse(50, 64, 4, 2.8, D) +
      line('M42 70 Q50 76 58 70'),
    eyeY: 56,
    eyeDx: 11,
    top: 31,
  }),
  drache: () => ({
    svg:
      pair((x) => poly(`${x(30)},36 ${x(22)},12 ${x(40)},28`, '#FAC775')) +
      head('#5DCAA5') +
      poly('44,32 50,20 56,32', '#1D9E75', `stroke="${D}" stroke-width="2" stroke-linejoin="round"`) +
      eyes(53, 12) +
      ellipse(50, 69, 14, 9, '#9FE1CB', `stroke="${D}" stroke-width="1.5"`) +
      ellipse(45, 67, 1.6, 2.2, D) +
      ellipse(55, 67, 1.6, 2.2, D) +
      line('M41 76 Q50 81 59 76') +
      poly('54,77.6 57.5,77 55.7,81.5', WHITE, `stroke="${D}" stroke-width="1"`),
    eyeY: 53,
    eyeDx: 12,
    top: 30,
  }),
  schaf: () => ({
    svg:
      blob([[50, 56, 26], ...ring(50, 56, 28, 11, 11)], WHITE) +
      pair((x, s) => ellipse(x(22), 58, 10, 5, '#444441', `${OL} transform="rotate(${15 * s} ${x(22)} 58)"`)) +
      ellipse(50, 63, 17, 20, '#444441', OL) +
      blob([[42, 44, 7], [50, 42, 8], [58, 44, 7]], WHITE) +
      eyes(60, 7, 3.4, WHITE, D) +
      pair((x) => circle(x(43), 60, 1.8, D)) +
      line('M46 73 Q50 76 54 73', WHITE, 1.8),
    eyeY: 60,
    eyeDx: 7,
    top: 24,
  }),
  alpaka: () => ({
    svg:
      pair((x, s) => ellipse(x(33), 25, 6, 17, '#E0A96D', `${OL} transform="rotate(${-16 * s} ${x(33)} 25)"`) + ellipse(x(33), 25, 2.5, 11, PINK, `transform="rotate(${-16 * s} ${x(33)} 25)"`)) +
      blob([[50, 93, 19], [39, 82, 10], [61, 82, 10], [50, 76, 15]], '#E0A96D') +
      ellipse(50, 56, 23, 24, '#E0A96D', OL) +
      blob([[39, 37, 8], [46, 32, 9], [55, 32, 9], [62, 37, 8], [50, 39, 9]], CREAM) +
      eyes(53, 11) +
      ellipse(50, 69, 13, 11, CREAM, `stroke="${D}" stroke-width="1.5"`) +
      ellipse(50, 64, 4.5, 3, D) +
      mouthT(67) +
      cheeks(65, 18),
    eyeY: 53,
    eyeDx: 11,
    top: 27,
  }),
  axolotl: () => ({
    svg:
      pair((x) =>
        [`M${x(27)} 46 Q${x(16)} 38 ${x(14)} 27`, `M${x(24)} 56 Q${x(14)} 53 ${x(7)} 50`, `M${x(25)} 66 Q${x(15)} 68 ${x(10)} 74`]
          .map((d) => line(d, D, 10) + line(d, ROSE, 5.5))
          .join(''),
      ) +
      head('#F7B6CF', 58, 31, 25) +
      eyes(55, 15) +
      line('M39 65 Q50 77 61 65', D, 2.5) +
      cheeks(65, 21),
    eyeY: 55,
    eyeDx: 15,
    top: 33,
  }),
  capybara: () => ({
    svg:
      pair((x) => ellipse(x(29), 32, 7, 9, '#8C5A2B', OL) + ellipse(x(29), 33, 3, 5, '#5C3A1C')) +
      `<rect x="23" y="30" width="54" height="56" rx="23" fill="#B07B46" ${OL}/>` +
      eyes(54, 11, 3.8) +
      `<rect x="33" y="62" width="34" height="21" rx="10" fill="#8C5A2B" stroke="${D}" stroke-width="2"/>` +
      pair((x) => ellipse(x(43), 68, 2, 2.8, D)) +
      line('M50 70 V74 M44 76 Q47 78 50 74 Q53 78 56 76') +
      cheeks(64, 21),
    eyeY: 54,
    eyeDx: 11,
    top: 31,
  }),
  rotpanda: () => ({
    svg:
      pair((x) => poly(`${x(19)},48 ${x(18)},17 ${x(43)},32`, '#C4501F') + poly(`${x(23)},40 ${x(22)},24 ${x(36)},32`, WHITE, '')) +
      head('#C4501F', 58, 32, 26) +
      pair((x, s) => ellipse(x(29), 66, 9, 7, WHITE, `transform="rotate(${25 * s} ${x(29)} 66)"`)) +
      pair((x, s) => ellipse(x(39), 45, 5, 3.2, WHITE, `transform="rotate(${-20 * s} ${x(39)} 45)"`)) +
      pair((x) => line(`M${x(37)} 58 Q${x(34)} 66 ${x(37)} 73`, '#712B13', 4)) +
      ellipse(50, 69, 12, 9, WHITE) +
      eyes(55, 11) +
      ellipse(50, 65, 4.5, 3, D) +
      mouthT(67),
    eyeY: 55,
    eyeDx: 11,
    top: 32,
  }),
  otter: () => ({
    svg:
      pair((x) => circle(x(23), 41, 8, '#7A5136', OL) + circle(x(23), 41, 3.5, '#D9B48F')) +
      head('#7A5136', 58, 30, 27) +
      `<path d="M23 66 Q28 52 40 60 Q50 54 60 60 Q72 52 77 66 Q70 84 50 84 Q30 84 23 66Z" fill="#EBD3B5"/>` +
      eyes(52, 12) +
      ellipse(50, 63, 7, 4.5, D) +
      mouthT(67) +
      whiskers(70) +
      cheeks(65, 20),
    eyeY: 52,
    eyeDx: 12,
    top: 32,
  }),
  robbe: () => ({
    svg:
      ellipse(50, 92, 34, 20, '#DCE3EA', OL) +
      head('#DCE3EA', 58, 29, 28) +
      circle(45, 37, 2.6, '#A9B6C4') +
      circle(53, 35, 1.8, '#A9B6C4') +
      circle(56, 41, 2.2, '#A9B6C4') +
      eyes(55, 13, 6) +
      pair((x) => ellipse(x(44), 70, 8, 6.5, WHITE, `stroke="${D}" stroke-width="1.5"`)) +
      ellipse(50, 65, 4.5, 3, D) +
      pair((x) => circle(x(41), 70, 0.9, D) + circle(x(45), 72, 0.9, D)) +
      whiskers(69) +
      cheeks(66, 23),
    eyeY: 55,
    eyeDx: 13,
    top: 31,
  }),
  reh: () => ({
    svg:
      pair((x) => line(`M${x(40)} 34 L${x(37)} 16 M${x(38)} 24 L${x(31)} 19`, '#8C5A2B', 4.5)) +
      pair((x, s) => ellipse(x(22), 42, 15, 8, '#C98A4B', `${OL} transform="rotate(${28 * s} ${x(22)} 42)"`) + ellipse(x(22), 42, 9, 4, PINK, `transform="rotate(${28 * s} ${x(22)} 42)"`)) +
      head('#C98A4B', 58, 26, 28) +
      circle(50, 36, 2.6, CREAM) +
      circle(43, 40, 2, CREAM) +
      circle(57, 40, 2, CREAM) +
      ellipse(50, 72, 14, 11, CREAM) +
      eyes(55, 11, 5.5) +
      pair((x) => line(`M${x(34)} 51 L${x(30)} 48`, D, 1.8)) +
      ellipse(50, 68, 5.5, 4, D) +
      smile(76, 4) +
      cheeks(66, 19),
    eyeY: 55,
    eyeDx: 11,
    top: 31,
  }),
  hamster: () => ({
    svg:
      pair((x) => circle(x(29), 33, 9, '#E8A04C', OL) + circle(x(29), 33, 5, PINK)) +
      blob([[50, 54, 25], [35, 68, 17], [65, 68, 17], [50, 68, 18]], '#E8A04C') +
      `<path d="M50 33 Q44 46 45 58 Q22 58 22 70 Q28 84 50 82 Q72 84 78 70 Q78 58 55 58 Q56 46 50 33Z" fill="${WHITE}"/>` +
      eyes(53, 12) +
      ellipse(50, 63, 3.5, 2.5, ROSE) +
      line('M50 65 V68 M45 68 Q47.5 71 50 68 Q52.5 71 55 68') +
      `<rect x="46.5" y="70" width="7" height="6" rx="1.2" fill="${WHITE}" stroke="${D}" stroke-width="1.2"/>` +
      line('M50 70 V76', D, 1) +
      cheeks(68, 22),
    eyeY: 53,
    eyeDx: 12,
    top: 31,
  }),
  elefant: () => ({
    svg:
      pair((x) => ellipse(x(21), 53, 18, 22, '#9DB4CC', OL) + ellipse(x(21), 53, 11, 15, PINK)) +
      head('#9DB4CC', 55, 24, 25) +
      `<path d="M42 62 Q43 75 45 81 Q48 90 57 88 Q63 86 62 80 Q57 83 55 79 Q56 71 58 62Z" fill="#9DB4CC" ${OL}/>` +
      line('M45.5 71 Q50 73 54.5 71 M46.5 77 Q50 79 53.5 77', D, 1.3) +
      eyes(53, 11) +
      cheeks(64, 17),
    eyeY: 53,
    eyeDx: 11,
    top: 31,
  }),
};

function extraSvg(extra: AvatarExtra, art: Art): string {
  const { eyeY: y, eyeDx: dx, top } = art;
  switch (extra) {
    case 'none':
      return '';
    case 'brille': {
      const r = Math.min(8, dx - 1.5);
      return (
        pair((x) => circle(x(50 - dx), y, r, 'rgb(255 255 255 / .25)', `stroke="${D}" stroke-width="2.5"`)) +
        line(`M${50 - dx + r} ${y} Q50 ${y - 3} ${50 + dx - r} ${y}`, D, 2.5)
      );
    }
    case 'fliege':
      return (
        poly('50,88 38,81 38,95', '#E24B4A', `stroke="${D}" stroke-width="2" stroke-linejoin="round"`) +
        poly('50,88 62,81 62,95', '#E24B4A', `stroke="${D}" stroke-width="2" stroke-linejoin="round"`) +
        circle(50, 88, 3.5, '#A32D2D', `stroke="${D}" stroke-width="1.5"`)
      );
    case 'partyhut':
      return (
        `<g transform="rotate(14 50 ${top})">` +
        poly(`40,${top + 3} 60,${top + 3} 50,${top - 21}`, '#7F77DD', `stroke="${D}" stroke-width="2" stroke-linejoin="round"`) +
        line(`M44 ${top - 6} L55.5 ${top - 9} M41.5 ${top} L58 ${top - 3}`, '#FAC775', 2.5) +
        circle(50, top - 21, 4, '#FAC775', `stroke="${D}" stroke-width="1.5"`) +
        '</g>'
      );
    case 'krone':
      return (
        poly(`36,${top + 4} 36,${top - 10} 43,${top - 3} 50,${top - 13} 57,${top - 3} 64,${top - 10} 64,${top + 4}`, '#FAC775', `stroke="${D}" stroke-width="2" stroke-linejoin="round"`) +
        circle(50, top - 1, 2.3, '#E24B4A') +
        circle(42, top, 1.6, '#378ADD') +
        circle(58, top, 1.6, '#378ADD')
      );
    case 'bluete':
      return (
        ring(71, top + 5, 5, 5, 4.5)
          .map(([x, yy, r]) => circle(x, yy, r, '#F4C0D1', `stroke="${D}" stroke-width="1.5"`))
          .join('') + circle(71, top + 5, 3, '#FAC775', `stroke="${D}" stroke-width="1.2"`)
      );
    case 'sonnenbrille': {
      const [l, r] = [50 - dx, 50 + dx];
      const glass = (x: number) => `<path d="M${x} ${y - 5}h16l-2 9q-6 4 -12 0z" fill="${D}" stroke="${D}" stroke-width="2" stroke-linejoin="round"/>`;
      return (
        glass(l - 9) +
        glass(r - 7) +
        line(`M${l + 6} ${y - 3}q${dx - 6} -3 ${2 * dx - 12} 0`) +
        line(`M${l - 5} ${y - 2}h4 M${r - 3} ${y - 2}h4`, WHITE, 1.8)
      );
    }
    case 'schal':
      return (
        `<g fill="#0F766E" stroke="${D}" stroke-width="2" stroke-linejoin="round"><path d="M25 78q25 14 50 0l3 9q-28 16 -56 0z"/><path d="M60 89l12 -2l3 13h-12z"/></g>` +
        line('M34 85l2 8 M46 88v9 M64 95h9', '#FDE68A', 2.5)
      );
    case 'kopfhoerer':
      return (
        line(`M20 ${y}C18 ${top - 14} 82 ${top - 14} 80 ${y}`, D, 5) +
        [13, 75].map((x) => `<rect x="${x}" y="${y - 9}" width="12" height="21" rx="6" fill="#4338CA" stroke="${D}" stroke-width="2.5"/>`).join('')
      );
  }
}

/** Komplettes SVG eines Avatars. */
export function avatarSvg(spec: AvatarSpec): string {
  const art = ANIMALS[spec.animal]();
  const bg = AVATAR_BACKGROUNDS[spec.color] ?? AVATAR_BACKGROUNDS[0];
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" fill="${bg}"/>${art.svg}${extraSvg(spec.extra, art)}</svg>`;
}

/** Punkt auf einem Kreis um die Mitte des Rahmens. */
function onFrame(deg: number, radius: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [Math.round((70 + radius * Math.cos(a)) * 10) / 10, Math.round((70 + radius * Math.sin(a)) * 10) / 10];
}

/** Rahmen um den Avatar, im 140er Feld; der Avatar ist darin der Kreis mit Radius 50 in der Mitte. */
export function frameSvg(frame: Exclude<AvatarFrame, 'none'>): string {
  const rim = (r: number, color: string, width: number) => circle(70, 70, r, 'none', `stroke="${color}" stroke-width="${width}"`);
  let body: string;
  if (frame === 'punkte') {
    const dots = Array.from({ length: 16 }, (_, i) => circle(...onFrame(i * 22.5, 63), 4.2, i % 2 ? '#FBBF24' : '#4338CA'));
    body = rim(55, '#4338CA', 4) + dots.join('');
  } else if (frame === 'lorbeer') {
    const leaves = [100, 122, 144, 166, 188, 210, 232]
      .flatMap((a) => [a, 180 - a])
      .map((a) => {
        const [x, y] = onFrame(a, 59);
        const turn = a + (a > 90 && a < 270 ? 60 : 120);
        return ellipse(x, y, 11, 5, '#15803D', `stroke="#052E16" stroke-width="1" transform="rotate(${turn} ${x} ${y})"`);
      });
    body = rim(53, '#15803D', 3) + leaves.join('') + circle(70, 130, 5, '#FBBF24', `stroke="${D}" stroke-width="1.5"`);
  } else {
    const rays = Array.from({ length: 18 }, (_, i) => {
      const a = i * 20;
      const points = [onFrame(a - 6, 53), onFrame(a, i % 2 ? 63 : 70), onFrame(a + 6, 53)].join(' ');
      return poly(points, '#FBBF24', 'stroke="#92400E" stroke-width="1.2" stroke-linejoin="round"');
    });
    body = rays.join('') + rim(53, '#D97706', 5);
  }
  return `<svg viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

/** Platzhalter für einen fehlenden Gegner (Einladung offen, Konto gelöscht). */
export const AVATAR_PLACEHOLDER = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" fill="#D3D1C7"/><circle cx="50" cy="40" r="16" fill="#888780"/><path d="M22 92 Q24 62 50 62 Q76 62 78 92Z" fill="#888780"/></svg>`;
