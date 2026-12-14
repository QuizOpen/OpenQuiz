import { beforeEach, describe, expect, it } from 'vitest';
import { addFriend, createFriendGame, forfeitGame, getGame, joinFriendGame, listFriends, type GameDeps } from '../src/games';
import { createTestEnv, makeAccount, playFriendGame, seedQuestions, type TestEnv } from './helpers';

let env: TestEnv;
let deps: GameDeps;

beforeEach(async () => {
  env = await createTestEnv();
  deps = { db: env.deps.db, now: env.deps.now, rng: env.deps.rng };
  await seedQuestions(deps.db);
});

describe('Bilanz gegen einen Gegner', () => {
  it('zählt Siege, Niederlagen und Unentschieden aus beiden Sichten, beim Ergebnis und in der Freundesliste', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    const other = await makeAccount(deps.db);
    await playFriendGame(deps, a, b, [true, false]);
    await playFriendGame(deps, b, a, [true, false]);
    await playFriendGame(deps, a, b, [true, true]);
    await playFriendGame(deps, a, other, [true, false]);
    const last = await playFriendGame(deps, a, b, [true, false]);
    await addFriend(deps, a, b);
    await addFriend(deps, b, a);

    expect((await getGame(deps, last, a)).record).toEqual({ won: 2, lost: 1, drawn: 1 });
    expect((await getGame(deps, last, b)).record).toEqual({ won: 1, lost: 2, drawn: 1 });
    expect((await listFriends(deps, a))[0]!.record).toEqual({ won: 2, lost: 1, drawn: 1 });
    expect((await listFriends(deps, b))[0]!.record).toEqual({ won: 1, lost: 2, drawn: 1 });
  });

  it('gibt es beim Ergebnis erst, wenn die Partie zu Ende ist; eine laufende zählt nirgends', async () => {
    const a = await makeAccount(deps.db);
    const b = await makeAccount(deps.db);
    await playFriendGame(deps, a, b, [true, false]);
    await addFriend(deps, a, b);
    const { inviteCode } = await createFriendGame(deps, b);
    const { gameId } = await joinFriendGame(deps, inviteCode, a);
    expect((await getGame(deps, gameId, a)).record).toBeNull();
    expect((await listFriends(deps, a))[0]!.record).toEqual({ won: 1, lost: 0, drawn: 0 });
    await forfeitGame(deps, gameId, a);
    expect((await getGame(deps, gameId, a)).record).toEqual({ won: 1, lost: 1, drawn: 0 });
  });
});
