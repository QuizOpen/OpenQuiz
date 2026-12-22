import { GAME_CONFIG } from '@openquiz/core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  chooseCategory,
  createFriendGame,
  getRoundReview,
  joinFriendGame,
  startQuestion,
  submitAnswer,
  type GameDeps,
} from '../src/games';
import {
  adminEditQuestion,
  adminListQuestions,
  importQuestions,
  decideContribution,
  proposeCorrection,
  type ImportFile,
} from '../src/questions';
import { adminQuestionStats } from '../src/stats';
import { createTestEnv, makeAccount, makeUser, seedQuestions, type TestEnv } from './helpers';

const CATEGORY = 'reihenfolge';
/** Je Frage andere Einträge; der Text ist wie bei den echten Fragen derselbe. */
const file: ImportFile = {
  language: 'de',
  source: 'Test',
  license: 'CC0 1.0',
  questions: Array.from({ length: 8 }, (_, n) => ({
    category: CATEGORY,
    text: 'Bring diese Filme in die Reihenfolge ihres Erscheinens, den ältesten zuerst.',
    order: [`Erster ${n}`, `Zweiter ${n}`, `Dritter ${n}`, `Vierter ${n}`],
    values: ['1950', '1960', '1970', '1980'],
  })),
};
const TYPES = ['order', 'text'];

let env: TestEnv;

async function addCategory(e: TestEnv): Promise<void> {
  await seedQuestions(e.services.games.db, 8, ['film', 'sport']);
  await e.services.games.db.query("INSERT INTO categories (id, name, position, question_type) VALUES ($1, 'Reihenfolge', 14, 'order')", [CATEGORY]);
}

beforeEach(async () => {
  env = await createTestEnv();
  await addCategory(env);
});

describe('Import', () => {
  const count = async () =>
    (await env.services.games.db.query<{ n: number }>('SELECT count(*)::int AS n FROM questions WHERE category_id = $1', [CATEGORY])).rows[0]!.n;

  it('speichert die richtige Folge und die Werte; doppelt ist erst dieselbe Auswahl', async () => {
    const first = await importQuestions(env.services.games.db, file, { status: 'approved' });
    expect(first).toMatchObject({ imported: 8, duplicates: 0, invalid: [] });
    const again = await importQuestions(env.services.games.db, { ...file, questions: [{ ...file.questions[0]!, order: [...file.questions[0]!.order!].reverse() }] });
    expect(again).toMatchObject({ imported: 0, duplicates: 1 });
    expect(await count()).toBe(8);
    const { rows } = await env.services.games.db.query<{ answers: string[]; correct_index: number; answer_values: string[] }>(
      "SELECT answers, correct_index, answer_values FROM question_versions WHERE answers[1] = 'Erster 0'",
    );
    expect(rows[0]).toEqual({ answers: file.questions[0]!.order, correct_index: 0, answer_values: file.questions[0]!.values });
  });

  it('weist Fragen ab, die nicht zum Fragetyp passen oder denen Werte fehlen', async () => {
    const result = await importQuestions(env.services.games.db, {
      language: 'de',
      questions: [
        { ...file.questions[0]!, values: undefined },
        { ...file.questions[0]!, category: 'film' },
        { category: CATEGORY, text: 'Welche Antwort ist richtig?', correct: 'A', wrong: ['B', 'C', 'D'] },
      ],
    });
    expect(result.imported).toBe(0);
    expect(result.invalid.map((i) => i.index)).toEqual([0, 1, 2]);
  });
});

describe('Im Spiel', () => {
  let deps: GameDeps;
  let a: string;
  let b: string;
  let gameId: string;

  const player = async () => {
    const id = await makeAccount(deps.db);
    await deps.db.query('UPDATE accounts SET question_types = $2 WHERE id = $1', [id, TYPES]);
    return id;
  };

  beforeEach(async () => {
    deps = env.services.games;
    await importQuestions(deps.db, file, { status: 'approved' });
    [a, b] = [await player(), await player()];
    const { inviteCode } = await createFriendGame(deps, a);
    gameId = (await joinFriendGame(deps, inviteCode, b)).gameId;
    await deps.db.query(`UPDATE games SET state = jsonb_set(state, '{rounds,0,categoryChoices}', $2::jsonb) WHERE id = $1`, [
      gameId,
      JSON.stringify([CATEGORY, 'film', 'sport']),
    ]);
    await chooseCategory(deps, gameId, b, CATEGORY, TYPES);
  });

  /** Die angezeigten Positionen in der richtigen Folge, gelesen aus den Namen der Einträge. */
  const solve = (answers: readonly string[]) =>
    ['Erster', 'Zweiter', 'Dritter', 'Vierter'].map((rank) => answers.findIndex((x) => x.startsWith(rank)));

  it('mischt die Einträge und verrät vor der Antwort weder Folge noch Werte', async () => {
    const question = await startQuestion(deps, gameId, b, TYPES);
    expect(question.ordering).toBe(true);
    expect(question.secondsLimit).toBe(GAME_CONFIG.secondsPerQuestion);
    expect(question.answers).toHaveLength(4);
    expect(JSON.stringify(question)).not.toContain('1950');
  });

  it('wertet nur die ganz richtige Folge und löst mit den Werten auf', async () => {
    const first = await startQuestion(deps, gameId, b, TYPES);
    const right = solve(first.answers);
    const solved = await submitAnswer(deps, gameId, b, right);
    expect(solved).toMatchObject({ correct: true, correctIndex: -1 });
    expect(solved.solution!.order).toEqual(right);
    expect(right.map((i) => solved.solution!.values[i])).toEqual(['1950', '1960', '1970', '1980']);

    const second = await startQuestion(deps, gameId, b, TYPES);
    const [w, x, y, z] = solve(second.answers) as [number, number, number, number];
    expect(await submitAnswer(deps, gameId, b, [w, x, z, y])).toMatchObject({ correct: false, timedOut: false });

    await startQuestion(deps, gameId, b, TYPES);
    expect(await submitAnswer(deps, gameId, b, null)).toMatchObject({ correct: false, timedOut: true });

    const log = await deps.db.query<{ choice: number | null }>('SELECT choice FROM answer_log ORDER BY question_index');
    expect(log.rows.map((r) => r.choice)).toEqual([0, 1, null]);
  });

  it('nimmt weder eine einzelne Position noch eine unvollständige Folge', async () => {
    await startQuestion(deps, gameId, b, TYPES);
    for (const bad of [0, [0, 1, 2], [0, 0, 1, 2]]) {
      await expect(submitAnswer(deps, gameId, b, bad)).rejects.toThrow('Ungültige Antwort');
    }
  });

  it('zeigt dem zweiten Spieler die Folge des ersten in seiner eigenen Anordnung und im Rückblick beide', async () => {
    for (let i = 0; i < 3; i++) {
      const q = await startQuestion(deps, gameId, b, TYPES);
      await submitAnswer(deps, gameId, b, solve(q.answers));
    }
    const question = await startQuestion(deps, gameId, a, TYPES);
    const out = await submitAnswer(deps, gameId, a, [...solve(question.answers)].reverse());
    expect(out.correct).toBe(false);
    expect(out.opponentAnswer).toEqual({ choice: solve(question.answers) });

    const review = await getRoundReview(deps, gameId, b, 0);
    expect(review[0]!.answers[0]).toMatch(/^Erster/);
    expect(review[0]!.ordering).toEqual({ values: ['1950', '1960', '1970', '1980'], mine: [0, 1, 2, 3], theirs: [3, 2, 1, 0] });

    const admin = await makeUser(deps.db, 'admin');
    const stats = await adminQuestionStats({ db: deps.db }, admin, { includeFew: true, categoryId: CATEGORY });
    expect(stats.questions.every((q) => q.values?.length === 4 && q.stats.current.choices.every((n) => n === 0))).toBe(true);
    expect(stats.questions.every((q) => !q.stats.current.suspicious)).toBe(true);
  });
});

describe('Korrekturen', () => {
  let questionId: string;

  beforeEach(async () => {
    await importQuestions(env.services.games.db, file, { status: 'approved' });
    questionId = (
      await env.services.games.db.query<{ question_id: string }>("SELECT question_id FROM question_versions WHERE answers[1] = 'Erster 0'")
    ).rows[0]!.question_id;
  });

  const content = () => ({
    text: file.questions[0]!.text,
    answers: file.questions[0]!.order!,
    correctIndex: 0,
    values: ['1951', '1960', '1970', '1980'],
  });

  const current = async (admin: string) =>
    (await adminListQuestions({ db: env.deps.db }, admin, { categoryId: CATEGORY, limit: 200 })).questions.find(
      (q) => q.id === questionId,
    )!.content;

  it('ändert nach Freigabe einen Wert; ohne Angabe bleiben die Werte', async () => {
    const deps = { db: env.deps.db, now: env.deps.now };
    const author = await makeUser(env.services.games.db, 'reviewer');
    const reviewer = await makeUser(env.services.games.db, 'admin');
    const { contributionId } = await proposeCorrection(deps, author, questionId, content());
    await decideContribution(deps, reviewer, contributionId, 'accept');
    expect((await current(reviewer)).values).toEqual(content().values);

    await adminEditQuestion(deps, reviewer, questionId, { ...content(), values: undefined, text: 'Bring diese Werke in die Reihenfolge.' });
    expect(await current(reviewer)).toMatchObject({ values: content().values, correctIndex: 0 });
  });

  it('lässt eine Frage nicht in eine Kategorie mit vier Antworten wechseln', async () => {
    const admin = await makeUser(env.services.games.db, 'admin');
    await expect(adminEditQuestion({ db: env.deps.db }, admin, questionId, { ...content(), categoryId: 'film' })).rejects.toThrow(
      'Die Frage passt nicht zum Fragetyp der Kategorie',
    );
  });
});
