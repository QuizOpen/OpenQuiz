import { describe, expect, it } from 'vitest';
import { AVATAR_ANIMALS, AVATAR_COLOR_COUNT, AVATAR_EXTRAS, DEFAULT_ANIMAL_COUNT, avatarOf, defaultAvatar, formatAvatar, parseAvatar } from '../src';

describe('Avatar', () => {
  it('liest, was formatAvatar schreibt', () => {
    for (const animal of AVATAR_ANIMALS) {
      for (const extra of AVATAR_EXTRAS) {
        const spec = { animal, color: AVATAR_COLOR_COUNT - 1, extra };
        expect(parseAvatar(formatAvatar(spec))).toEqual(spec);
      }
    }
  });

  it('lehnt alles außerhalb des Katalogs ab', () => {
    for (const bad of ['', 'fuchs', 'fuchs-1', 'drachen-1-1', 'fuchs-10-0', 'fuchs-1-6', 'Fuchs-1-1', 'fuchs-1-1 ', '<svg>-1-1']) {
      expect(parseAvatar(bad), bad).toBeNull();
    }
    expect(parseAvatar(null)).toBeNull();
  });

  it('leitet aus derselben ID immer denselben Avatar ab', () => {
    expect(defaultAvatar('a1b2')).toEqual(defaultAvatar('a1b2'));
  });

  it('behält die abgeleiteten Avatare, auch wenn Tiere dazukommen', () => {
    expect(formatAvatar(defaultAvatar('a1b2'))).toBe('affe-1-0');
    expect(formatAvatar(defaultAvatar('00000000-0000-4000-8000-000000000001'))).toBe('baer-0-4');
  });

  it('verteilt IDs über alle Ausgangstiere und Farben', () => {
    const specs = Array.from({ length: 2000 }, (_, i) => defaultAvatar(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`));
    expect(new Set(specs.map((s) => s.animal))).toEqual(new Set(AVATAR_ANIMALS.slice(0, DEFAULT_ANIMAL_COUNT)));
    expect(new Set(specs.map((s) => s.color)).size).toBe(AVATAR_COLOR_COUNT);
    expect(new Set(specs.map((s) => s.extra)).size).toBe(AVATAR_EXTRAS.length);
  });

  it('nimmt die eigene Wahl vor der abgeleiteten', () => {
    expect(avatarOf('x', 'kuh-2-4')).toEqual({ animal: 'kuh', color: 2, extra: 'krone' });
    expect(avatarOf('x', 'kaputt')).toEqual(defaultAvatar('x'));
  });
});
