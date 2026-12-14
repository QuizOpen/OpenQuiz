import { describe, expect, it } from 'vitest';
import {
  AVATAR_ANIMALS,
  AVATAR_COLOR_COUNT,
  AVATAR_EXTRAS,
  AVATAR_FRAMES,
  DEFAULT_ANIMAL_COUNT,
  UNLOCKS,
  avatarOf,
  defaultAvatar,
  formatAvatar,
  nextUnlock,
  parseAvatar,
  requiredLevel,
  unlocksBetween,
} from '../src';

describe('Avatar', () => {
  it('liest, was formatAvatar schreibt', () => {
    for (const animal of AVATAR_ANIMALS) {
      for (const extra of AVATAR_EXTRAS) {
        for (const frame of AVATAR_FRAMES) {
          const spec = { animal, color: AVATAR_COLOR_COUNT - 1, extra, frame };
          expect(parseAvatar(formatAvatar(spec))).toEqual(spec);
        }
      }
    }
  });

  it('lehnt alles außerhalb des Katalogs ab', () => {
    for (const bad of ['', 'fuchs', 'fuchs-1', 'drachen-1-1', 'fuchs-10-0', 'fuchs-1-9', 'fuchs-1-1-0', 'fuchs-1-1-4', 'fuchs-1-1-', 'Fuchs-1-1', 'fuchs-1-1 ', '<svg>-1-1']) {
      expect(parseAvatar(bad), bad).toBeNull();
    }
    expect(parseAvatar(null)).toBeNull();
  });

  it('leitet aus derselben ID immer denselben Avatar ab', () => {
    expect(defaultAvatar('a1b2')).toEqual(defaultAvatar('a1b2'));
  });

  it('behält die abgeleiteten Avatare, auch wenn Tiere dazukommen', () => {
    expect(formatAvatar(defaultAvatar('a1b2'))).toBe('affe-1-0');
    expect(formatAvatar(defaultAvatar('00000000-0000-4000-8000-000000000001'))).toBe('baer-0-0');
  });

  it('verteilt IDs über alle Ausgangstiere und Farben', () => {
    const specs = Array.from({ length: 2000 }, (_, i) => defaultAvatar(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`));
    expect(new Set(specs.map((s) => s.animal))).toEqual(new Set(AVATAR_ANIMALS.slice(0, DEFAULT_ANIMAL_COUNT)));
    expect(new Set(specs.map((s) => s.color)).size).toBe(AVATAR_COLOR_COUNT);
    // Abgeleitet wird nur freies Zubehör, sonst trüge jemand etwas, das er nicht wählen kann.
    expect(new Set(specs.map((s) => s.extra))).toEqual(new Set(['none', 'brille', 'fliege', 'bluete']));
    expect(new Set(specs.map(requiredLevel))).toEqual(new Set([1]));
  });

  it('nimmt die eigene Wahl vor der abgeleiteten', () => {
    expect(avatarOf('x', 'kuh-2-4')).toEqual({ animal: 'kuh', color: 2, extra: 'krone', frame: 'none' });
    expect(avatarOf('x', 'kaputt')).toEqual(defaultAvatar('x'));
  });
});

describe('Freischaltungen', () => {
  it('gibt bei Level 2, 3, 5, 8 und 12 Zubehör, bei 10, 15 und 20 einen Rahmen', () => {
    expect(UNLOCKS.map((u) => [u.level, 'extra' in u ? u.extra : u.frame])).toEqual([
      [2, 'partyhut'],
      [3, 'sonnenbrille'],
      [5, 'schal'],
      [8, 'kopfhoerer'],
      [10, 'punkte'],
      [12, 'krone'],
      [15, 'lorbeer'],
      [20, 'strahlen'],
    ]);
  });

  it('kennt das Level, das eine Wahl braucht: das höchste ihrer Teile', () => {
    const spec = { animal: 'kuh', color: 2, extra: 'none', frame: 'none' } as const;
    expect(requiredLevel(spec)).toBe(1);
    expect(requiredLevel({ ...spec, extra: 'brille' })).toBe(1);
    expect(requiredLevel({ ...spec, extra: 'partyhut' })).toBe(2);
    expect(requiredLevel({ ...spec, extra: 'krone' })).toBe(12);
    expect(requiredLevel({ ...spec, extra: 'schal' })).toBe(5);
    expect(requiredLevel({ ...spec, extra: 'schal', frame: 'punkte' })).toBe(10);
  });

  it('nennt, was zwischen zwei Leveln dazukommt, und das nächste Teil', () => {
    expect(unlocksBetween(2, 3).map((u) => u.level)).toEqual([3]);
    expect(unlocksBetween(3, 4)).toEqual([]);
    expect(unlocksBetween(1, 12).map((u) => u.level)).toEqual([2, 3, 5, 8, 10, 12]);
    expect(nextUnlock(1)?.level).toBe(2);
    expect(nextUnlock(10)?.level).toBe(12);
    expect(nextUnlock(20)).toBeNull();
  });
});
