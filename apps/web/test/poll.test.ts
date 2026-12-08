import { describe, expect, it } from 'vitest';
import { WAIT_POLL, waitPollDelay } from '../src/lib/poll';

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
