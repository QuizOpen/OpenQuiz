import { beforeEach, describe, expect, it } from 'vitest';
import { levelFromXp, xpForLevel } from '@openquiz/core';
import { changeAvatar, getAccount, markLevelSeen, mergeGuestInto } from '../src/auth';
import { createTestEnv, makeAccount, type TestEnv } from './helpers';

let env: TestEnv;

beforeEach(async () => {
  env = await createTestEnv();
});

const atLevel = (id: string, level: number) => env.deps.db.query('UPDATE accounts SET xp = $2 WHERE id = $1', [id, xpForLevel(level)]);

describe('Freigeschaltete Teile', () => {
  it('lassen sich erst ab ihrem Level wählen', async () => {
    const a = await makeAccount(env.deps.db);
    await atLevel(a, 4);
    await expect(changeAvatar(env.deps.db, a, 'kuh-1-6')).resolves.toMatchObject({ avatar: 'kuh-1-6' });
    for (const locked of ['kuh-1-7', 'kuh-1-0-1']) {
      await expect(changeAvatar(env.deps.db, a, locked)).rejects.toMatchObject({ code: 'avatar_locked' });
    }
    await atLevel(a, 10);
    await expect(changeAvatar(env.deps.db, a, 'kuh-1-7-1')).resolves.toMatchObject({ avatar: 'kuh-1-7-1' });
  });

  it('nennen in der Meldung das nötige Level', async () => {
    const a = await makeAccount(env.deps.db);
    await expect(changeAvatar(env.deps.db, a, 'kuh-1-0-3')).rejects.toThrow('Dafür brauchst du Level 20');
  });
});

describe('Gesehene Medaille', () => {
  it('merkt sich das Level, nie höher als erreicht und nie wieder tiefer', async () => {
    const a = await makeAccount(env.deps.db);
    expect((await getAccount(env.deps.db, a))!.levelSeen).toBe(1);
    await atLevel(a, 5);
    expect((await markLevelSeen(env.deps.db, a, 99)).levelSeen).toBe(5);
    expect((await markLevelSeen(env.deps.db, a, 2)).levelSeen).toBe(5);
  });

  it('behält beim Zusammenführen den höheren Stand, das neue Level aus beiden XP wird noch gezeigt', async () => {
    const guest = await makeAccount(env.deps.db);
    const target = await makeAccount(env.deps.db);
    // Zweimal Level 4 ergibt zusammen Level 5.
    await atLevel(guest, 4);
    await atLevel(target, 4);
    await markLevelSeen(env.deps.db, guest, 4);
    await env.deps.db.transaction((tx) => mergeGuestInto(tx, guest, target, '2026-01-01'));
    const merged = (await getAccount(env.deps.db, target))!;
    expect(merged.levelSeen).toBe(4);
    expect(levelFromXp(merged.xp)).toBe(5);
  });
});
