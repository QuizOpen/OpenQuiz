import { describe, expect, it } from 'vitest';
import {
  GAME_CONFIG,
  answerQuestion,
  chooseCategory,
  createGame,
  forfeit,
  progressBetween,
  startQuestion,
  type GameState,
  type PoolQuestion,
} from '../src';

const CATS = ['geo', 'history', 'science', 'sport', 'art', 'music'];

function newGame(): GameState {
  return createGame({
    id: 'g1',
    players: ['alice', 'bob'],
    mode: 'random',
    starter: 0,
    categoryChoices: Array.from({ length: GAME_CONFIG.rounds }, (_, i) => [CATS[i % 6]!, CATS[(i + 1) % 6]!, CATS[(i + 2) % 6]!]),
    now: 0,
  });
}

const questions = (categoryId: string): PoolQuestion[] =>
  [0, 1, 2].map((n) => ({ id: `${categoryId}-${n}`, categoryId, correctIndex: n, version: n + 1 }));

describe('progressBetween', () => {
  it('meldet eine Kategoriewahl mit den angebotenen Kategorien', () => {
    const before = newGame();
    const after = chooseCategory(before, 0, 'history', questions('history'), 10);
    expect(progressBetween(before, after)).toEqual({
      answers: [],
      picks: [{ roundIndex: 0, offered: ['geo', 'history', 'science'], chosen: 'history' }],
      decided: [],
    });
  });

  it('meldet genau die neue Antwort mit Frage, Fassung und Position', () => {
    let state = chooseCategory(newGame(), 0, 'geo', questions('geo'), 10);
    state = answerQuestion(startQuestion(state, 0, 20), 0, 0, 1_020).state;
    const before = startQuestion(state, 0, 2_000);
    const after = answerQuestion(before, 0, null, 3_000).state;

    const { answers, picks } = progressBetween(before, after);
    expect(picks).toEqual([]);
    expect(answers).toEqual([
      {
        roundIndex: 0,
        questionIndex: 1,
        slot: 0,
        categoryId: 'geo',
        question: { id: 'geo-1', categoryId: 'geo', correctIndex: 1, version: 2 },
        answer: { questionId: 'geo-1', choice: null, correct: false, elapsedMs: 1_000 },
        point: null,
      },
    ]);
  });

  it('meldet nichts für Züge ohne Antwort oder Wahl', () => {
    const before = chooseCategory(newGame(), 0, 'geo', questions('geo'), 10);
    expect(progressBetween(before, startQuestion(before, 0, 20))).toEqual({ answers: [], picks: [], decided: [] });
    expect(progressBetween(before, forfeit(before, 1, 30))).toEqual({ answers: [], picks: [], decided: [] });
  });
});
