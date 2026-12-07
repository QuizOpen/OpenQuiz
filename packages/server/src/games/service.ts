import { randomBytes } from 'node:crypto';
import {
  answerOrder,
  GAME_CONFIG,
  GameRuleError,
  answerQuestion,
  applyExpiry,
  checkInactivity,
  chooseCategory as coreChooseCategory,
  countsForElo,
  createGame,
  currentActor,
  forfeit as coreForfeit,
  markReminderSent,
  pickCategoryChoices,
  pickQuestions,
  scoreForSlot0,
  toPlayerView,
  updateElo,
  type GameState,
  type PoolQuestion,
  type Slot,
} from '@openquiz/core';
import type { Queryable } from '../db/types';
import { settleGameProgress } from '../progression/xp';
import {
  DEFAULT_GAMES_CONFIG,
  GAME_LANGUAGES,
  GameError,
  type GameDeps,
  type GameDetail,
  type GamesConfig,
  type GameSummary,
  type NotificationKind,
  type OpponentInfo,
  type QuestionForPlayer,
} from './types';

const DAY = 86_400_000;

export const cfg = (deps: GameDeps): GamesConfig => ({ ...DEFAULT_GAMES_CONFIG, ...deps.config });
/** Sprache einer neuen Partie: die gewünschte, wenn unterstützt, sonst die Voreinstellung. */
export const gameLanguage = (deps: GameDeps, requested?: string | null): string =>
  requested && (GAME_LANGUAGES as readonly string[]).includes(requested) ? requested : cfg(deps).language;
export const nowOf = (deps: GameDeps): Date => (deps.now ?? (() => new Date()))();
const rngOf = (deps: GameDeps) => deps.rng ?? Math.random;

export interface GameRow {
  id: string;
  mode: 'friend' | 'random';
  status: 'waiting' | 'active' | 'finished' | 'forfeited';
  player0_id: string | null;
  player1_id: string | null;
  invite_code: string | null;
  state: GameState | null;
  turn_key: string | null;
  turn_started_at: Date | null;
  language: string;
  elo_before: number[] | null;
  elo_after: number[] | null;
  last_activity_at: Date;
  created_at: Date;
}

const GAME_COLUMNS = `id, mode, status, player0_id, player1_id, invite_code, state, turn_key,
  turn_started_at, language, elo_before, elo_after, last_activity_at, created_at`;

export async function loadGame(tx: Queryable, id: string, lock = false): Promise<GameRow> {
  const { rows } = await tx.query<GameRow>(
    `SELECT ${GAME_COLUMNS} FROM games WHERE id = $1 ${lock ? 'FOR UPDATE' : ''}`,
    [id],
  );
  if (!rows[0]) throw new GameError('not_found', 'Partie nicht gefunden');
  return rows[0];
}

function slotFor(game: GameRow, accountId: string): Slot {
  if (game.player0_id === accountId) return 0;
  if (game.player1_id === accountId) return 1;
  throw new GameError('forbidden', 'Du gehörst nicht zu dieser Partie');
}

function requireState(game: GameRow): GameState {
  if (!game.state || game.status === 'waiting') {
    throw new GameError('invalid_state', 'Die Partie hat noch nicht begonnen');
  }
  return game.state;
}

async function saveState(tx: Queryable, game: GameRow, state: GameState, now: Date, extra: { turnKey?: string | null } = {}) {
  await tx.query(
    `UPDATE games SET state = $2::jsonb, status = $3, last_activity_at = $4, turn_key = $5,
            turn_started_at = CASE WHEN $5::text IS NULL THEN NULL ELSE turn_started_at END
      WHERE id = $1`,
    [game.id, JSON.stringify(state), state.status, now, extra.turnKey ?? null],
  );
}

export async function notify(deps: GameDeps, accountId: string | null | undefined, gameId: string, kind: NotificationKind) {
  if (!accountId || !deps.notifier) return;
  try {
    await deps.notifier.notify({ accountId, gameId, kind });
  } catch {
    // Eine fehlgeschlagene Benachrichtigung darf nie einen Spielzug verhindern.
  }
}

// ---------------------------------------------------------------------------
// Einladungen und Beitritt
// ---------------------------------------------------------------------------

export async function assertBelowGameLimit(deps: GameDeps, tx: Queryable, accountId: string): Promise<void> {
  const { rows } = await tx.query<{ is_guest: boolean }>('SELECT is_guest FROM accounts WHERE id = $1', [accountId]);
  if (!rows[0]) throw new GameError('forbidden', 'Konto nicht gefunden');
  const limit = rows[0].is_guest ? cfg(deps).maxActiveGamesGuest : cfg(deps).maxActiveGamesRegistered;
  const count = await tx.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM games
      WHERE status IN ('waiting', 'active') AND (player0_id = $1 OR player1_id = $1)`,
    [accountId],
  );
  if ((count.rows[0]?.n ?? 0) >= limit) {
    throw new GameError(
      'limit_reached',
      rows[0].is_guest
        ? `Als Gast kannst du höchstens ${limit} Partien gleichzeitig spielen. Sichere dein Konto per E-Mail für mehr.`
        : `Du kannst höchstens ${limit} Partien gleichzeitig spielen.`,
    );
  }
}

export async function isBlocked(tx: Queryable, a: string, b: string): Promise<boolean> {
  const { rowCount } = await tx.query(
    `SELECT 1 FROM blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
    [a, b],
  );
  return rowCount > 0;
}

/** Legt eine wartende Partie mit Einladungscode an. */
export async function createFriendGame(
  deps: GameDeps,
  accountId: string,
  language?: string | null,
): Promise<{ gameId: string; inviteCode: string }> {
  const now = nowOf(deps);
  return deps.db.transaction(async (tx) => {
    await assertBelowGameLimit(deps, tx, accountId);
    const inviteCode = randomBytes(9).toString('base64url');
    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO games (mode, status, player0_id, invite_code, language, last_activity_at, created_at)
       VALUES ('friend', 'waiting', $1, $2, $3, $4, $4) RETURNING id`,
      [accountId, inviteCode, gameLanguage(deps, language), now],
    );
    return { gameId: rows[0]!.id, inviteCode };
  });
}

export interface InviteInfo {
  gameId: string;
  creator: OpponentInfo;
  expired: boolean;
  /** Sprache der Fragen in dieser Partie. */
  language: string;
}

/** Vorschau für den Einladungslink; verlangt kein Konto. */
export async function getInvite(deps: GameDeps, inviteCode: string): Promise<InviteInfo> {
  const { rows } = await deps.db.query<{
    id: string;
    created_at: Date;
    id2: string;
    nickname: string;
    avatar: string | null;
    is_guest: boolean;
    language: string;
  }>(
    `SELECT g.id, g.created_at, g.language, a.id AS id2, a.nickname, a.avatar, a.is_guest
       FROM games g JOIN accounts a ON a.id = g.player0_id
      WHERE g.invite_code = $1 AND g.status = 'waiting'`,
    [inviteCode],
  );
  const row = rows[0];
  if (!row) throw new GameError('not_found', 'Diese Einladung gibt es nicht mehr');
  const expired = nowOf(deps).getTime() - new Date(row.created_at).getTime() > cfg(deps).inviteTtlDays * DAY;
  return {
    gameId: row.id,
    expired,
    language: row.language,
    creator: { id: row.id2, nickname: row.nickname, avatar: row.avatar, isGuest: row.is_guest },
  };
}

/** Kategorien, aus denen genug freigegebene Fragen vorhanden sind. */
async function playableCategories(deps: GameDeps, tx: Queryable, language: string): Promise<string[]> {
  const { rows } = await tx.query<{ category_id: string }>(
    `SELECT category_id FROM questions
      WHERE status = 'approved' AND language = $1
      GROUP BY category_id HAVING count(*) >= $2 ORDER BY category_id`,
    [language, cfg(deps).minQuestionsPerCategory],
  );
  return rows.map((r) => r.category_id);
}

/** Startet die Partie, sobald beide Spieler feststehen. Die Zeile muss gesperrt sein. */
export async function startGame(
  deps: GameDeps,
  tx: Queryable,
  game: GameRow,
  player0: string,
  player1: string,
  now: Date,
): Promise<GameState> {
  const categories = await playableCategories(deps, tx, game.language);
  if (categories.length < GAME_CONFIG.categoryChoices) {
    throw new GameError('not_enough_questions', 'Es sind noch nicht genug Fragen für eine Partie vorhanden');
  }
  const state = createGame({
    id: game.id,
    players: [player0, player1],
    mode: game.mode,
    starter: 0,
    categoryChoices: pickCategoryChoices(categories, rngOf(deps)),
    now: now.getTime(),
  });
  await tx.query(
    `UPDATE games SET status = 'active', player0_id = $2, player1_id = $3, state = $4::jsonb,
            invite_code = NULL, last_activity_at = $5, turn_key = NULL, turn_started_at = NULL
      WHERE id = $1`,
    [game.id, player0, player1, JSON.stringify(state), now],
  );
  return state;
}

/** Nimmt eine Einladung an. Nach dem Beitritt ist der Einladende zuerst dran. */
export async function joinFriendGame(deps: GameDeps, inviteCode: string, accountId: string): Promise<{ gameId: string }> {
  const now = nowOf(deps);
  const result = await deps.db.transaction(async (tx) => {
    const found = await tx.query<{ id: string }>(
      `SELECT id FROM games WHERE invite_code = $1 AND status = 'waiting' FOR UPDATE`,
      [inviteCode],
    );
    if (!found.rows[0]) throw new GameError('not_found', 'Diese Einladung gibt es nicht mehr');
    const game = await loadGame(tx, found.rows[0].id, true);
    const creator = game.player0_id!;
    if (creator === accountId) throw new GameError('self_join', 'Du kannst nicht gegen dich selbst spielen');
    if (now.getTime() - new Date(game.created_at).getTime() > cfg(deps).inviteTtlDays * DAY) {
      throw new GameError('expired', 'Diese Einladung ist abgelaufen');
    }
    if (await isBlocked(tx, creator, accountId)) throw new GameError('blocked', 'Diese Partie ist nicht möglich');
    await assertBelowGameLimit(deps, tx, accountId);
    await startGame(deps, tx, game, creator, accountId, now);
    return { gameId: game.id, creator };
  });
  await notify(deps, result.creator, result.gameId, 'game_started');
  return { gameId: result.gameId };
}

/** Zieht eine wartende Einladung zurück. */
export async function cancelWaitingGame(deps: GameDeps, gameId: string, accountId: string): Promise<void> {
  await deps.db.transaction(async (tx) => {
    const game = await loadGame(tx, gameId, true);
    if (game.player0_id !== accountId) throw new GameError('forbidden', 'Nur der Einladende kann die Einladung zurückziehen');
    if (game.status !== 'waiting') throw new GameError('invalid_state', 'Die Partie läuft bereits');
    await tx.query('DELETE FROM games WHERE id = $1', [gameId]);
  });
}

// ---------------------------------------------------------------------------
// Ansichten
// ---------------------------------------------------------------------------

async function loadOpponent(tx: Queryable, id: string | null): Promise<OpponentInfo | null> {
  if (!id) return null;
  const { rows } = await tx.query<{ id: string; nickname: string; avatar: string | null; is_guest: boolean }>(
    'SELECT id, nickname, avatar, is_guest FROM accounts WHERE id = $1 AND deleted_at IS NULL',
    [id],
  );
  const r = rows[0];
  return r ? { id: r.id, nickname: r.nickname, avatar: r.avatar, isGuest: r.is_guest } : null;
}

export async function getGame(deps: GameDeps, gameId: string, accountId: string): Promise<GameDetail> {
  const game = await loadGame(deps.db, gameId);
  const slot = slotFor(game, accountId);
  const opponentId = slot === 0 ? game.player1_id : game.player0_id;
  const cats = await deps.db.query<{ id: string; name: string }>('SELECT id, name FROM categories');
  const state = game.state;
  let eloChange: number | null = null;
  if (game.elo_before && game.elo_after) eloChange = game.elo_after[slot]! - game.elo_before[slot]!;
  return {
    id: game.id,
    status: game.status,
    mode: game.mode,
    inviteCode: game.status === 'waiting' ? game.invite_code : null,
    opponent: await loadOpponent(deps.db, opponentId),
    view: state ? toPlayerView(state, slot) : null,
    categories: Object.fromEntries(cats.rows.map((c) => [c.id, c.name])),
    eloChange,
    lastActivityAt: new Date(game.last_activity_at),
  };
}

export async function listGames(deps: GameDeps, accountId: string): Promise<GameSummary[]> {
  const { rows } = await deps.db.query<GameRow>(
    `SELECT ${GAME_COLUMNS} FROM games
      WHERE player0_id = $1 OR player1_id = $1
      ORDER BY (status IN ('waiting','active')) DESC, last_activity_at DESC LIMIT 100`,
    [accountId],
  );
  const out: GameSummary[] = [];
  for (const game of rows) {
    const slot = slotFor(game, accountId);
    const state = game.state;
    const actor = state ? currentActor(state) : null;
    out.push({
      id: game.id,
      status: game.status,
      mode: game.mode,
      inviteCode: game.status === 'waiting' ? game.invite_code : null,
      opponent: await loadOpponent(deps.db, slot === 0 ? game.player1_id : game.player0_id),
      myTurn: actor?.slot === slot,
      scores: state ? toPlayerView(state, slot).scores : null,
      mySlot: slot,
      winner: state?.winner ?? null,
      lastActivityAt: new Date(game.last_activity_at),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Spielzüge
// ---------------------------------------------------------------------------

async function loadPoolForCategory(tx: Queryable, language: string, categoryId: string): Promise<PoolQuestion[]> {
  const { rows } = await tx.query<{ id: string; category_id: string; correct_index: number }>(
    `SELECT q.id, q.category_id, v.correct_index
       FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
      WHERE q.status = 'approved' AND q.language = $1 AND q.category_id = $2`,
    [language, categoryId],
  );
  return rows.map((r) => ({ id: r.id, categoryId: r.category_id, correctIndex: r.correct_index }));
}

export async function chooseCategory(deps: GameDeps, gameId: string, accountId: string, categoryId: string): Promise<GameDetail> {
  const now = nowOf(deps);
  await deps.db.transaction(async (tx) => {
    const game = await loadGame(tx, gameId, true);
    const slot = slotFor(game, accountId);
    const state = requireState(game);

    // Zuerst die Regeln prüfen, damit Unberechtigte keine Frageninfos auslösen.
    const actor = currentActor(state);
    if (!actor || actor.slot !== slot || actor.action !== 'choose_category') {
      throw new GameError('rule_violation', 'Du musst gerade keine Kategorie wählen');
    }
    if (!state.rounds[actor.roundIndex]!.categoryChoices.includes(categoryId)) {
      throw new GameError('rule_violation', 'Diese Kategorie steht in dieser Runde nicht zur Wahl');
    }

    const pool = await loadPoolForCategory(tx, game.language, categoryId);
    const used = new Set(state.rounds.flatMap((r) => r.questions.map((q) => q.id)));
    const seenRes = await tx.query<{ question_id: string }>(
      `SELECT question_id FROM seen_questions WHERE account_id IN ($1, $2)`,
      [game.player0_id, game.player1_id],
    );
    const seen = new Set(seenRes.rows.map((r) => r.question_id));

    let picked: PoolQuestion[];
    try {
      picked = pickQuestions(pool, categoryId, used, seen, rngOf(deps));
    } catch {
      throw new GameError('not_enough_questions', 'In dieser Kategorie sind nicht genug Fragen vorhanden');
    }
    let next: GameState;
    try {
      next = coreChooseCategory(state, slot, categoryId, picked, now.getTime());
    } catch (err) {
      if (err instanceof GameRuleError) throw new GameError('rule_violation', err.message);
      throw err;
    }
    await saveState(tx, game, next, now);
    for (const player of [game.player0_id, game.player1_id]) {
      if (!player) continue;
      for (const q of picked) {
        await tx.query(
          'INSERT INTO seen_questions (account_id, question_id, seen_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
          [player, q.id, now],
        );
      }
    }
  });
  return getGame(deps, gameId, accountId);
}

const turnKey = (roundIndex: number, questionIndex: number, slot: Slot) => `${roundIndex}:${questionIndex}:${slot}`;

/**
 * Liefert die aktuelle Frage ohne die richtige Antwort. Beim ersten Abruf startet die
 * serverseitige Uhr; spätere Abrufe liefern die verbleibende Zeit.
 */
/**
 * Anzeige-Reihenfolge der Antworten für einen Spieler: `order[angezeigt] = gespeicherter Index`.
 * Hängt von Partie, Spieler und Frage ab und bleibt stabil, damit ein Neuladen nichts verändert.
 */
export function answerDisplayOrder(gameId: string, slot: 0 | 1, roundIndex: number, questionIndex: number): number[] {
  return answerOrder(`${gameId}:${slot}:${roundIndex}:${questionIndex}`, GAME_CONFIG.answersPerQuestion);
}

export async function getCurrentQuestion(deps: GameDeps, gameId: string, accountId: string): Promise<QuestionForPlayer> {
  const now = nowOf(deps);
  return deps.db.transaction(async (tx) => {
    const game = await loadGame(tx, gameId, true);
    const slot = slotFor(game, accountId);
    const state = requireState(game);
    const actor = currentActor(state);
    if (!actor || actor.slot !== slot || actor.action !== 'answer') {
      throw new GameError('invalid_state', 'Gerade ist keine Frage für dich offen');
    }
    const key = turnKey(actor.roundIndex, actor.questionIndex, slot);
    let startedAt = game.turn_started_at ? new Date(game.turn_started_at) : null;
    if (game.turn_key !== key || !startedAt) {
      startedAt = now;
      await tx.query('UPDATE games SET turn_key = $2, turn_started_at = $3 WHERE id = $1', [game.id, key, now]);
    }
    const round = state.rounds[actor.roundIndex]!;
    const question = round.questions[actor.questionIndex]!;
    const { rows } = await tx.query<{ text: string; answers: string[] }>(
      `SELECT v.text, v.answers FROM questions q
         JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
        WHERE q.id = $1`,
      [question.id],
    );
    if (!rows[0]) throw new GameError('not_found', 'Frage nicht gefunden');
    const limit = GAME_CONFIG.secondsPerQuestion;
    const elapsed = (now.getTime() - startedAt.getTime()) / 1000;
    const order = answerDisplayOrder(game.id, slot, actor.roundIndex, actor.questionIndex);
    const stored = rows[0].answers;
    return {
      questionId: question.id,
      roundIndex: actor.roundIndex,
      questionIndex: actor.questionIndex,
      totalQuestions: GAME_CONFIG.questionsPerRound,
      categoryId: round.categoryId!,
      text: rows[0].text,
      answers: order.map((i) => stored[i]!),
      secondsLimit: limit,
      secondsLeft: Math.max(0, Math.round((limit - elapsed) * 10) / 10),
    };
  });
}

export interface AnswerOutcome {
  correct: boolean;
  timedOut: boolean;
  correctIndex: number;
  game: GameDetail;
}

export async function submitAnswer(
  deps: GameDeps,
  gameId: string,
  accountId: string,
  choice: number | null,
): Promise<AnswerOutcome> {
  const now = nowOf(deps);
  const outcome = await deps.db.transaction(async (tx) => {
    const game = await loadGame(tx, gameId, true);
    const slot = slotFor(game, accountId);
    const state = requireState(game);
    const actor = currentActor(state);
    if (!actor || actor.slot !== slot || actor.action !== 'answer') {
      throw new GameError('invalid_state', 'Gerade ist keine Frage für dich offen');
    }
    const key = turnKey(actor.roundIndex, actor.questionIndex, slot);
    if (game.turn_key !== key || !game.turn_started_at) {
      throw new GameError('invalid_state', 'Die Frage wurde noch nicht gestartet');
    }
    const elapsedMs = now.getTime() - new Date(game.turn_started_at).getTime();
    // Der Spieler wählt eine angezeigte Position; gespeichert und gewertet wird der Original-Index.
    const order = answerDisplayOrder(game.id, slot, actor.roundIndex, actor.questionIndex);
    if (choice !== null && (!Number.isInteger(choice) || choice < 0 || choice >= order.length)) {
      throw new GameError('rule_violation', 'Ungültige Antwort');
    }
    const originalChoice = choice === null ? null : order[choice]!;
    let res;
    try {
      res = answerQuestion(state, slot, { choice: originalChoice, elapsedMs }, now.getTime());
    } catch (err) {
      if (err instanceof GameRuleError) throw new GameError('rule_violation', err.message);
      throw err;
    }
    await saveState(tx, game, res.state, now);
    if (res.state.status !== 'active') await finishGame(deps, tx, game, res.state, now);
    const after = currentActor(res.state);
    const result = { ...res.result, correctIndex: order.indexOf(res.result.correctIndex) };
    return { game, slot, result, state: res.state, nextActor: after };
  });

  const { game, slot, state, nextActor } = outcome;
  const otherId = slot === 0 ? game.player1_id : game.player0_id;
  if (state.status !== 'active') {
    await notify(deps, otherId, gameId, 'game_finished');
  } else if (nextActor && nextActor.slot !== slot) {
    await notify(deps, otherId, gameId, 'your_turn');
  }
  return { ...outcome.result, game: await getGame(deps, gameId, accountId) };
}

export async function forfeitGame(deps: GameDeps, gameId: string, accountId: string): Promise<GameDetail> {
  const now = nowOf(deps);
  const { game, slot } = await deps.db.transaction(async (tx) => {
    const game = await loadGame(tx, gameId, true);
    const slot = slotFor(game, accountId);
    const state = requireState(game);
    if (state.status !== 'active') throw new GameError('invalid_state', 'Die Partie ist bereits beendet');
    const next = coreForfeit(state, slot, now.getTime());
    await saveState(tx, game, next, now);
    await finishGame(deps, tx, game, next, now);
    return { game, slot };
  });
  await notify(deps, slot === 0 ? game.player1_id : game.player0_id, gameId, 'game_finished');
  return getGame(deps, gameId, accountId);
}

// ---------------------------------------------------------------------------
// Spielende: Statistik und Elo
// ---------------------------------------------------------------------------

async function finishGame(deps: GameDeps, tx: Queryable, game: GameRow, state: GameState, now: Date): Promise<void> {
  const ids = [game.player0_id, game.player1_id];
  const winner = state.winner === null ? null : String(state.winner);
  await tx.query(`UPDATE games SET winner = $2, finished_at = $3 WHERE id = $1`, [game.id, winner, now]);

  for (const id of ids) {
    if (id) await tx.query('UPDATE accounts SET games_played = games_played + 1 WHERE id = $1', [id]);
  }

  await settleGameProgress(tx, game.id, state, now, cfg(deps).timeZone);

  // Elo nur für Zufallsgegner und nur, wenn beide Konten noch existieren.
  const score0 = scoreForSlot0(state);
  if (countsForElo(state) && score0 !== null && ids[0] && ids[1]) {
    const { rows } = await tx.query<{ id: string; elo: number }>(
      'SELECT id, elo FROM accounts WHERE id IN ($1, $2) FOR UPDATE',
      [ids[0], ids[1]],
    );
    const elo = new Map(rows.map((r) => [r.id, r.elo]));
    const before0 = elo.get(ids[0]);
    const before1 = elo.get(ids[1]);
    if (before0 !== undefined && before1 !== undefined) {
      const [after0, after1] = updateElo(before0, before1, score0);
      await tx.query('UPDATE accounts SET elo = $2 WHERE id = $1', [ids[0], after0]);
      await tx.query('UPDATE accounts SET elo = $2 WHERE id = $1', [ids[1], after1]);
      await tx.query(
        'UPDATE games SET elo_before = ARRAY[$2::int, $3::int], elo_after = ARRAY[$4::int, $5::int] WHERE id = $1',
        [game.id, before0, before1, after0, after1],
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Inaktivität (regelmäßig aufrufen, z. B. alle 10 Minuten)
// ---------------------------------------------------------------------------

export async function processInactivity(
  deps: GameDeps,
): Promise<{ reminded: number; expired: number; invitesRemoved: number }> {
  const now = nowOf(deps);
  let reminded = 0;
  let expired = 0;

  const { rows } = await deps.db.query<{ id: string }>(`SELECT id FROM games WHERE status = 'active'`);
  for (const { id } of rows) {
    const events: { accountId: string | null; kind: NotificationKind }[] = [];
    await deps.db.transaction(async (tx) => {
      const game = await loadGame(tx, id, true);
      if (game.status !== 'active' || !game.state) return;
      const status = checkInactivity(game.state, now.getTime());
      if (status.kind === 'reminder') {
        await tx.query('UPDATE games SET state = $2::jsonb WHERE id = $1', [
          game.id,
          JSON.stringify(markReminderSent(game.state)),
        ]);
        events.push({ accountId: status.slot === 0 ? game.player0_id : game.player1_id, kind: 'reminder' });
        reminded++;
      } else if (status.kind === 'expired') {
        const next = applyExpiry(game.state, now.getTime());
        await saveState(tx, game, next, now);
        await finishGame(deps, tx, game, next, now);
        events.push({ accountId: status.slot === 0 ? game.player1_id : game.player0_id, kind: 'game_finished' });
        expired++;
      }
    });
    for (const e of events) await notify(deps, e.accountId, id, e.kind);
  }

  const cutoff = new Date(now.getTime() - cfg(deps).inviteTtlDays * DAY);
  const removed = await deps.db.query(`DELETE FROM games WHERE status = 'waiting' AND created_at < $1`, [cutoff]);
  return { reminded, expired, invitesRemoved: removed.rowCount };
}


export interface ReviewedQuestion {
  questionId: string;
  categoryId: string;
  text: string;
  answers: string[];
  correctIndex: number;
  myChoice: number | null;
  correct: boolean;
}

/**
 * Alle Fragen einer eigenen, abgeschlossenen Runde samt richtiger Antwort, damit man sie ohne Zeitdruck
 * melden oder korrigieren kann. Erst verfügbar, wenn man die ganze Runde selbst beantwortet hat.
 */
export async function getRoundReview(deps: GameDeps, gameId: string, accountId: string, roundIndex: number): Promise<ReviewedQuestion[]> {
  return deps.db.transaction(async (tx) => {
    const game = await loadGame(tx, gameId, false);
    const slot = slotFor(game, accountId);
    const state = requireState(game);
    const round = state.rounds[roundIndex];
    if (!round || round.answers[slot].length < GAME_CONFIG.questionsPerRound) {
      throw new GameError('invalid_state', 'Du kannst Fragen erst nach deiner abgeschlossenen Runde prüfen');
    }
    const result: ReviewedQuestion[] = [];
    for (const [i, q] of round.questions.entries()) {
      const { rows } = await tx.query<{ text: string; answers: string[] }>(
        `SELECT v.text, v.answers FROM questions qq
           JOIN question_versions v ON v.question_id = qq.id AND v.version = qq.current_version
          WHERE qq.id = $1`,
        [q.id],
      );
      if (!rows[0]) continue;
      const a = round.answers[slot][i]!;
      result.push({
        questionId: q.id,
        categoryId: round.categoryId!,
        text: rows[0].text,
        answers: rows[0].answers,
        correctIndex: q.correctIndex,
        myChoice: a.choice,
        correct: a.correct,
      });
    }
    return result;
  });
}
