import { describe, expect, it } from 'vitest';
import { authConfig, createMemoryMailer } from '../src/auth';
import { createServices } from '../src/services';
import type { Db } from '../src/db/types';

const db = {} as Db;
const auth = authConfig({ baseUrl: 'https://quiz.example', secret: 'test-secret-0123456789' });

describe('createServices', () => {
  it('gibt allen Modulen dieselbe Uhr, Zufallsquelle und Zeitzone', () => {
    const now = () => new Date(0);
    const rng = () => 0.5;
    const s = createServices({ db, mailer: createMemoryMailer(), auth, now, rng, timeZone: 'America/New_York' });
    expect(s.timeZone).toBe('America/New_York');
    expect(s.games.config?.timeZone).toBe('America/New_York');
    for (const deps of [s.auth, s.games, s.questions]) {
      expect(deps.db).toBe(db);
      expect(deps.now).toBe(now);
    }
    expect(s.auth.rng).toBe(rng);
    expect(s.games.rng).toBe(rng);
  });

  it('nimmt ohne Angabe die Standard-Zeitzone', () => {
    expect(createServices({ db, mailer: createMemoryMailer(), auth }).timeZone).toBe('Europe/Berlin');
  });
});
