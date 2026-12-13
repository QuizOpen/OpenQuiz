import { describe, expect, it } from 'vitest';
import { nextGameId } from '../src/lib/next-game';

const game = (id: string, hour: number, over: Partial<{ status: 'active' | 'finished'; myTurn: boolean }> = {}) => ({
  id,
  status: 'active' as const,
  myTurn: true,
  lastActivityAt: `2026-12-01T${String(hour).padStart(2, '0')}:00:00.000Z`,
  ...over,
});

describe('Nächste Partie', () => {
  it('nimmt die am längsten wartende, in der man dran ist', () => {
    expect(nextGameId([game('neu', 12), game('alt', 9)], 'x')).toBe('alt');
  });

  it('übergeht die offene Partie, fremde Züge und beendete', () => {
    const games = [game('offen', 1), game('gegner', 2, { myTurn: false }), game('vorbei', 3, { status: 'finished' }), game('dran', 4)];
    expect(nextGameId(games, 'offen')).toBe('dran');
    expect(nextGameId(games.slice(0, 3), 'offen')).toBeNull();
  });
});
