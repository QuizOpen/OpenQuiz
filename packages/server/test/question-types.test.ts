import { beforeEach, describe, expect, it } from 'vitest';
import { GAME_CONFIG, type GameState } from '@openquiz/core';
import { getSessionAccount } from '../src/auth/sessions';
import { createGuest } from '../src/auth';
import {
  chooseCategory,
  createFriendGame,
  findRandomOpponent,
  joinFriendGame,
  matchWaiting,
  startQuestion,
  type GameDeps,
} from '../src/games';
import { CATEGORY_IDS, createTestEnv, makeAccount, seedQuestions, type TestEnv } from './helpers';

/** Eine Kategorie mit einem Fragetyp, den heute noch keine Oberfläche kann. */
const PICTURES = 'bilderraetsel';
const NEW_TYPE = ['image', 'text'];

let env: TestEnv;
let deps: GameDeps;

beforeEach(async () => {
  env = await createTestEnv();
  deps = env.services.games;
  // Nur wenige Textkategorien, damit die neue in jeder Partie unter den Angeboten wäre.
  await seedQuestions(deps.db, 8, CATEGORY_IDS.slice(0, 3));
  await seedQuestions(deps.db, 8, [PICTURES]);
  await deps.db.query("UPDATE categories SET question_type = 'image' WHERE id = $1", [PICTURES]);
});

async function player(types?: string[]): Promise<string> {
  const id = await makeAccount(deps.db);
  if (types) await deps.db.query('UPDATE accounts SET question_types = $2 WHERE id = $1', [id, types]);
  return id;
}

async function readState(gameId: string): Promise<GameState> {
  return (await deps.db.query('SELECT state FROM games WHERE id = $1', [gameId])).rows[0]!.state;
}

const offered = async (gameId: string) => new Set((await readState(gameId)).rounds.flatMap((r) => r.categoryChoices));

/** Einladung von `inviter`, angenommen von `joiner`, der damit zuerst wählt. */
async function invitedGame(inviter: string, joiner: string): Promise<string> {
  const { inviteCode } = await createFriendGame(deps, inviter);
  return (await joinFriendGame(deps, inviteCode, joiner)).gameId;
}

/** Setzt die Angebote der ersten Runde, damit die neue Kategorie sicher zur Wahl steht. */
async function offerFirst(gameId: string): Promise<void> {
  await deps.db.query(`UPDATE games SET state = jsonb_set(state, '{rounds,0,categoryChoices}', $2::jsonb) WHERE id = $1`, [
    gameId,
    JSON.stringify([PICTURES, CATEGORY_IDS[0], CATEGORY_IDS[1]]),
  ]);
}

describe('Angebote und Fragetypen', () => {
  it('bietet einen neuen Fragetyp an, wenn beide ihn darstellen können', async () => {
    const gameId = await invitedGame(await player(NEW_TYPE), await player(NEW_TYPE));
    expect(await offered(gameId)).toContain(PICTURES);
  });

  it.each([
    ['der Einladende', undefined, NEW_TYPE],
    ['der Beitretende', NEW_TYPE, undefined],
  ])('bietet ihn nicht an, wenn %s ihn nicht kann', async (_who, inviter, joiner) => {
    const gameId = await invitedGame(await player(inviter), await player(joiner));
    expect(await offered(gameId)).not.toContain(PICTURES);
  });

  it('prüft auch bei Zufallspartien beide, auch ohne Anfrage eines der beiden', async () => {
    const direct = await player(NEW_TYPE);
    await findRandomOpponent(deps, direct);
    const second = await findRandomOpponent(deps, await player());
    expect(second.matched).toBe(true);
    expect(await offered((second as { gameId: string }).gameId)).not.toContain(PICTURES);

    // Erst die Wartezeit weitet das Elo-Fenster; dann paart der Hintergrundlauf.
    const c = await makeAccount(deps.db, { elo: 1500 });
    const d = await makeAccount(deps.db, { elo: 1700 });
    await deps.db.query('UPDATE accounts SET question_types = $2 WHERE id IN ($1, $3)', [c, NEW_TYPE, d]);
    await findRandomOpponent(deps, c);
    await findRandomOpponent(deps, d);
    env.clock.advance(5 * 60_000);
    expect(await matchWaiting(deps)).toBe(1);
    const { rows } = await deps.db.query<{ id: string }>('SELECT id FROM games WHERE player0_id IN ($1, $2)', [c, d]);
    expect(await offered(rows[0]!.id)).toContain(PICTURES);
  });
});

describe('Oberfläche, die den Fragetyp nicht kann', () => {
  let gameId: string;
  let a: string;

  beforeEach(async () => {
    a = await player(NEW_TYPE);
    gameId = await invitedGame(await player(NEW_TYPE), a);
    await offerFirst(gameId);
  });

  it('kann die Kategorie nicht wählen, eine andere aber schon', async () => {
    await expect(chooseCategory(deps, gameId, a, PICTURES)).rejects.toMatchObject({ code: 'update_required' });
    expect((await readState(gameId)).rounds[0]!.categoryId).toBeNull();
    expect((await deps.db.query('SELECT 1 FROM seen_questions')).rowCount).toBe(0);
    await chooseCategory(deps, gameId, a, CATEGORY_IDS[0]!);
  });

  it('startet beim Abruf der Frage keine Uhr; auf einem aktuellen Gerät läuft sie ganz', async () => {
    await chooseCategory(deps, gameId, a, PICTURES, NEW_TYPE);
    await expect(startQuestion(deps, gameId, a)).rejects.toMatchObject({ code: 'update_required' });
    expect((await readState(gameId)).questionStartedAt).toBeNull();
    env.clock.advance(60_000);
    const question = await startQuestion(deps, gameId, a, NEW_TYPE);
    expect(question.secondsLeft).toBe(GAME_CONFIG.secondsPerQuestion);
  });
});

describe('Meldung der Oberfläche', () => {
  it('merkt sich je Konto die letzte, außer vom Hintergrund-Abruf', async () => {
    const { account, sessionToken } = await createGuest(env.services.auth, { ip: '10.1.2.3' });
    const seen = async (opts: Parameters<typeof getSessionAccount>[3]) =>
      (await getSessionAccount(deps.db, sessionToken, env.clock.now, opts))!.questionTypes;
    const stored = async () =>
      (await deps.db.query<{ question_types: string[] }>('SELECT question_types FROM accounts WHERE id = $1', [account.id])).rows[0]!.question_types;

    expect(await stored()).toEqual(['text']);
    expect(await seen({ questionTypes: NEW_TYPE })).toEqual(NEW_TYPE);
    expect(await stored()).toEqual(NEW_TYPE);
    await seen({ questionTypes: ['text'], background: true });
    expect(await stored()).toEqual(NEW_TYPE);
    await seen({ questionTypes: ['text'] });
    expect(await stored()).toEqual(['text']);
  });
});
