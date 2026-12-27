import { beforeEach, describe, expect, it } from 'vitest';
import { currentActor, type GameState } from '@openquiz/core';
import {
  chooseCategory,
  createFriendGame,
  forfeitGame,
  getGame,
  getRoundReview,
  joinFriendGame,
  processInactivity,
  startQuestion,
  submitAnswer,
  type GameDeps,
} from '../src/games';
import { getPlayerStats } from '../src/progression';
import { adminQuestionStats, adminStatsOverview } from '../src/stats';
import { createTestEnv, makeAccount, makeUser, seedQuestions, shownIndex, type TestEnv } from './helpers';

const TYPES = ['estimate', 'text', 'zoom'];
const TARGET = 2962;
const HOUR = 3_600_000;

let env: TestEnv;
let deps: GameDeps;
let alice: string;
let bob: string;

/** Drei Kategorien eines Fragetyps, sonst keine: So besteht die ganze Partie aus dieser Art von Fragen. */
async function seedDuel(type: 'estimate' | 'zoom' | 'text') {
  const categories = ['schaetzen', 'messen', 'raten'];
  await seedQuestions(deps.db, 40, categories);
  await deps.db.query('UPDATE categories SET question_type = $1', [type]);
  if (type !== 'estimate') return;
  await deps.db.query(
    `UPDATE question_versions SET answers = '{}', correct_index = 0,
       estimate_target = $1, estimate_min = 2000, estimate_max = 4000, estimate_step = 10, estimate_unit = 'm'`,
    [TARGET],
  );
}

/** Partie von alice (Spieler 0) gegen bob. */
async function newGame(): Promise<string> {
  const { inviteCode } = await createFriendGame(deps, bob);
  return (await joinFriendGame(deps, inviteCode, alice)).gameId;
}

const stateOf = async (gameId: string) =>
  (await deps.db.query<{ state: GameState }>('SELECT state FROM games WHERE id = $1', [gameId])).rows[0]!.state;

/** Wählt, falls nötig, die Kategorie `schaetzen`, und gibt zurück, wer antworten muss. */
async function ready(gameId: string) {
  const state = await stateOf(gameId);
  let actor = currentActor(state)!;
  const account = actor.slot === 0 ? alice : bob;
  if (actor.action === 'choose_category') {
    const offer = state.rounds[actor.roundIndex]!.categoryChoices;
    await chooseCategory(deps, gameId, account, offer.includes('schaetzen') ? 'schaetzen' : offer[0]!, TYPES);
    actor = currentActor(await stateOf(gameId))!;
  }
  return { slot: actor.slot, account: actor.slot === 0 ? alice : bob };
}

/** Beantwortet die nächste offene Frage mit einem Schätzwert; `undefined` = keine Antwort. */
async function estimate(gameId: string, value: number | undefined) {
  const { account } = await ready(gameId);
  await startQuestion(deps, gameId, account, TYPES);
  return submitAnswer(deps, gameId, account, null, { estimate: value });
}

/** Beantwortet die nächste Zoomfrage nach `serverMs`: richtig (`clientMs`) oder falsch. */
async function zoom(gameId: string, right: boolean, clientMs: number, serverMs = clientMs + 200) {
  const { slot, account } = await ready(gameId);
  const question = await startQuestion(deps, gameId, account, TYPES);
  const state = await stateOf(gameId);
  const correct = state.rounds[question.roundIndex]!.questions[question.questionIndex]!.correctIndex;
  const original = right ? correct : (correct + 1) % 4;
  env.clock.advance(serverMs);
  return submitAnswer(deps, gameId, account, await shownIndex(deps.db, gameId, slot, question.roundIndex, question.questionIndex, original), { clientMs });
}

const times = async (n: number, play: () => Promise<unknown>) => {
  for (let i = 0; i < n; i++) await play();
};

const statsOf = (accountId: string) => getPlayerStats(deps.db, accountId, '2026-01-01');
const mastered = async (accountId: string) =>
  Object.fromEntries((await statsOf(accountId)).mastery.map((m) => [m.categoryId, m.count]));

beforeEach(async () => {
  env = await createTestEnv();
  deps = env.services.games;
  alice = await makeAccount(deps.db);
  bob = await makeAccount(deps.db);
  await deps.db.query('UPDATE accounts SET question_types = $1', [TYPES]);
});

describe('Schätzfragen', () => {
  beforeEach(() => seedDuel('estimate'));

  it('zeigt dem ersten Spieler den Punkt als offen und entscheidet ihn mit der zweiten Antwort', async () => {
    const gameId = await newGame();
    const first = await estimate(gameId, 2900);
    expect(first.duel).toEqual({ kind: 'estimate', target: TARGET, mine: { point: null, estimate: 2900, elapsedMs: 0 }, theirs: null });
    expect(first.game.view!.scores).toEqual([0, 0]);
    await times(2, () => estimate(gameId, 2900));

    const second = await estimate(gameId, 3200);
    expect(second.duel).toMatchObject({ mine: { point: false, estimate: 3200 }, theirs: { point: true, estimate: 2900 } });
    // Nach Spielerplatz: alice (0) war näher dran; beide sehen dasselbe.
    expect(second.game.view!.scores).toEqual([1, 0]);
    expect((await getGame(deps, gameId, alice)).view!.scores).toEqual([1, 0]);
  });

  it('liefert im Rückblick beide Werte, die Lösung und die Punkte', async () => {
    const gameId = await newGame();
    await times(3, () => estimate(gameId, 2900));
    const open = await getRoundReview(deps, gameId, alice, 0);
    expect(open[0]!.duel).toMatchObject({ target: TARGET, mine: { point: null, estimate: 2900 }, theirs: null });

    await times(3, () => estimate(gameId, undefined));
    const decided = await getRoundReview(deps, gameId, alice, 0);
    expect(decided[0]!.duel).toMatchObject({ mine: { point: true }, theirs: { point: false, estimate: null } });
  });

  it('zählt nicht für die Trefferquote, ein gewonnener Punkt aber für die Meisterschaft', async () => {
    const gameId = await newGame();
    await times(3, () => estimate(gameId, 2900));
    // Offen zählt noch nichts.
    expect(await mastered(alice)).toEqual({});
    await times(3, () => estimate(gameId, 100));

    expect(await statsOf(alice)).toMatchObject({ answers: 0, correct: 0, accuracy: null, categories: [] });
    expect(await mastered(alice)).toEqual({ schaetzen: 3 });
    expect(await mastered(bob)).toEqual({});
  });

  it('steht nicht in der Fragenstatistik und zählt nicht für das Band', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const gameId = await newGame();
    await times(6, () => estimate(gameId, 2900));

    const stats = await adminQuestionStats({ db: deps.db, now: deps.now }, admin, { includeFew: true });
    expect(stats.total).toBe(0);
    const overview = await adminStatsOverview({ db: deps.db, now: deps.now }, admin, {});
    expect(overview.answers).toEqual([]);
    expect(overview.topPlayers).toEqual([]);
    expect((await deps.db.query('SELECT 1 FROM answer_tallies')).rows).toEqual([]);
  });

  it.each([
    ['Aufgabe des Gegners', async (gameId: string) => void (await forfeitGame(deps, gameId, bob))],
    ['eigener Aufgabe', async (gameId: string) => void (await forfeitGame(deps, gameId, alice))],
    [
      'Verfall',
      async () => {
        env.clock.advance(100 * HOUR);
        await processInactivity(deps);
      },
    ],
  ])('gibt offene Punkte nach %s dem, der geantwortet hat', async (_name, end) => {
    const gameId = await newGame();
    // Eine gemeinsame erste Runde, in der alles gleich nah ist; in der zweiten antwortet nur bob.
    await times(6, () => estimate(gameId, TARGET));
    await estimate(gameId, 10);
    await estimate(gameId, undefined);
    expect(await mastered(bob)).toEqual({ schaetzen: 3 });
    expect((await getGame(deps, gameId, bob)).view!.scores).toEqual([3, 3]);

    await end(gameId);
    expect((await getGame(deps, gameId, bob)).view!.scores).toEqual([3, 4]);
    expect(await mastered(bob)).toEqual({ schaetzen: 4 });
  });

  it('vergibt die Meisterschaft beim Partie-Ende samt der zuletzt entschiedenen Punkte', async () => {
    // Bronze ab 25 Punkten in einer Kategorie: zwei Partien zu je 18, alice immer näher dran.
    let gameId = '';
    for (let game = 0; game < 2; game++) {
      gameId = await newGame();
      for (let turn = 0; turn < 36; turn++) {
        const { account } = await ready(gameId);
        await estimate(gameId, account === alice ? TARGET : 0);
      }
    }
    const detail = await getGame(deps, gameId, alice);
    expect(detail).toMatchObject({ status: 'finished' });
    expect(detail.view).toMatchObject({ scores: [18, 0], winner: 0 });
    expect(detail.mastery).toEqual([{ categoryId: 'schaetzen', tier: 1, xp: expect.any(Number) }]);
  });
});

describe('Zoomfragen', () => {
  beforeEach(() => seedDuel('zoom'));

  it('gibt den Punkt der schnelleren richtigen Antwort nach der Zeit des Clients', async () => {
    const gameId = await newGame();
    const first = await zoom(gameId, true, 4000, 5500);
    expect(first).toMatchObject({ correct: true, duel: { kind: 'zoom', target: null, mine: { point: null, elapsedMs: 4000 }, theirs: null } });
    await times(2, () => zoom(gameId, false, 3000));

    // Nach der Uhr des Servers wäre bob schneller.
    const second = await zoom(gameId, true, 5000, 5100);
    expect(second.duel).toMatchObject({ mine: { point: false, elapsedMs: 5000 }, theirs: { point: true, elapsedMs: 4000 } });
    expect(second.opponentAnswer).not.toBeNull();
  });

  it('zählt für Trefferquote, Meisterschaft und Band wie eine Frage mit vier Antworten, auch ohne Punkt', async () => {
    const gameId = await newGame();
    await times(3, () => zoom(gameId, true, 2000));
    await times(3, () => zoom(gameId, true, 9000));

    expect(await statsOf(bob)).toMatchObject({ answers: 3, correct: 3, accuracy: 1 });
    expect(await mastered(bob)).toEqual({ schaetzen: 3 });
    const tallies = await deps.db.query<{ n: number }>('SELECT sum(answers)::int AS n FROM answer_tallies');
    expect(tallies.rows[0]!.n).toBe(6);
  });
});

describe('Fragen mit vier Antworten', () => {
  it('haben keinen Vergleich', async () => {
    await seedDuel('text');
    const gameId = await newGame();
    const { account } = await ready(gameId);
    await startQuestion(deps, gameId, account, TYPES);
    expect((await submitAnswer(deps, gameId, account, 0, { clientMs: 1 })).duel).toBeNull();
  });
});
