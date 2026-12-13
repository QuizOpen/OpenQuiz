import { describe, expect, it } from 'vitest';
import { WAIT_POLL, awaitsOthers, waitPollDelay } from '../src/lib/poll';

describe('Abfrageabstand beim Warten', () => {
  it('beginnt kurz und wächst, solange sich nichts ändert', () => {
    expect(waitPollDelay(0)).toBe(WAIT_POLL.firstMs);
    expect(waitPollDelay(1)).toBeGreaterThan(waitPollDelay(0));
    expect(waitPollDelay(3)).toBeGreaterThan(waitPollDelay(2));
  });

  it('bleibt bei der Obergrenze', () => {
    expect(waitPollDelay(100)).toBe(WAIT_POLL.maxMs);
  });
});

describe('Wann die Spielseite nachfragt', () => {
  const detail = (status: 'waiting' | 'active' | 'finished', turnSlot: 0 | 1 = 0) =>
    ({ status, view: { mySlot: 0, turn: { slot: turnSlot } } }) as Parameters<typeof awaitsOthers>[0];

  it('bei offener Einladung und während der Gegner am Zug ist', () => {
    expect(awaitsOthers(detail('waiting'))).toBe(true);
    expect(awaitsOthers(detail('active', 1))).toBe(true);
  });

  it('nicht beim eigenen Zug, nach dem Ende oder ohne Partie', () => {
    expect(awaitsOthers(detail('active', 0))).toBe(false);
    expect(awaitsOthers(detail('finished', 1))).toBe(false);
    expect(awaitsOthers(null)).toBe(false);
  });
});
