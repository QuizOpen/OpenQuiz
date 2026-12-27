import { createHash, randomBytes } from 'node:crypto';
import { IMAGE_COLUMNS, IMAGE_JOIN, mapImage, openImage, type ImageCredit, type QuestionImage } from '../questions/images';
import { ESTIMATE_COLUMNS, mapEstimate } from '../questions/content';
import {
  answerOrder,
  answerPoint,
  bandOf,
  GAME_CONFIG,
  GameRuleError,
  answerQuestion as coreAnswerQuestion,
  applyExpiry,
  checkCategoryChoice,
  checkInactivity,
  chooseCategory as coreChooseCategory,
  createGame,
  currentActor,
  dayKey,
  duelKindOf,
  ESTIMATE_QUESTION_TYPE,
  estimateScale,
  forfeit as coreForfeit,
  localHour,
  markLastCallSent,
  markReminderSent,
  openQuestion,
  orderingFromRank,
  orderingRank,
  other,
  pickCategoryChoices,
  pickQuestions,
  questionTimeLeft,
  questionTypeIsOrdering,
  settleGame,
  STREAK,
  streakStatus,
  TEXT_QUESTION_TYPE,
  startQuestion as coreStartQuestion,
  toPlayerView,
  type AnswerExtra,
  type DuelKind,
  type EstimateScale,
  type GameState,
  type Point,
  type PlayerStanding,
  type PoolQuestion,
  type Slot,
  type Tally,
} from '@openquiz/core';
import { LAST_SEEN_RESOLUTION_MS } from '../auth/sessions';
import { getClubResults, recordClubResults } from '../clubs/results';
import type { Queryable } from '../db/types';
import { getHeadToHeads } from '../progression/player-stats';
import { flameColumns, flameOf, recordStreakDay, streakOf, type StreakRow } from '../progression/streak';
import { awardMastery, getMasteryAwards } from '../progression/mastery';
import { playableCategoryIds } from '../questions/playable';
import { awardXp } from '../progression/xp';
import { recordProgress } from '../stats/record';
import { loadBalancing } from '../stats/service';
import {
  DEFAULT_GAMES_CONFIG,
  GAME_LANGUAGES,
  GameError,
  type GameDeps,
  type GameDetail,
  type GamesConfig,
  type GameSummary,
  type GameNotificationKind,
  type OpponentInfo,
  type QuestionForPlayer,
} from './types';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const cfg = (deps: GameDeps): GamesConfig => ({ ...DEFAULT_GAMES_CONFIG, ...deps.config });
/** Sprache einer neuen Partie: die gewünschte, wenn unterstützt, sonst die Voreinstellung. */
export const gameLanguage = (deps: GameDeps, requested?: string | null): string =>
  requested && (GAME_LANGUAGES as readonly string[]).includes(requested) ? requested : cfg(deps).language;
export const nowOf = (deps: GameDeps): Date => (deps.now ?? (() => new Date()))();
const rngOf = (deps: GameDeps) => deps.rng ?? Math.random;
/** Kalendertag der Instanz, für Serie und Flamme. */
export const todayOf = (deps: GameDeps): string => dayKey(nowOf(deps), cfg(deps).timeZone);

export interface GameRow {
  id: string;
  mode: 'friend' | 'random';
  status: 'waiting' | 'active' | 'finished' | 'forfeited' | 'cancelled';
  player0_id: string | null;
  player1_id: string | null;
  invite_code: string | null;
  state: GameState | null;
  language: string;
  /** Als Revanche angelegt: Spieler 0 hat sie gefordert, Spieler 1 kann sie ablehnen. */
  rematch: boolean;
  /** Aus einem Club gestartet: Spieler 1 kann ablehnen. `club_id` ist `null`, wenn der Club aufgelöst wurde. */
  club_challenge: boolean;
  club_id: string | null;
  /** Abgebrochen durch Verfall vor der ersten gemeinsamen Runde. */
  lapsed: boolean;
  /** Geheimnis der Mischung; `null` bei Partien von davor. */
  shuffle_salt: string | null;
  elo_before: number[] | null;
  elo_after: number[] | null;
  last_activity_at: Date;
  created_at: Date;
}

const GAME_COLUMN_NAMES = [
  'id', 'mode', 'status', 'player0_id', 'player1_id', 'invite_code', 'state',
  'language', 'rematch', 'club_challenge', 'club_id', 'lapsed', 'shuffle_salt', 'elo_before', 'elo_after', 'last_activity_at', 'created_at',
] as const;
const GAME_COLUMNS = GAME_COLUMN_NAMES.join(', ');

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
  if (game.status === 'cancelled') throw new GameError('invalid_state', 'Die Partie wurde abgebrochen');
  return game.state;
}

/** Speichert den Spielzustand; Status und letzte Aktivität der Zeile folgen ihm. */
async function saveState(tx: Queryable, gameId: string, state: GameState) {
  await tx.query(
    `UPDATE games SET state = $2::jsonb, status = $3, last_activity_at = $4 WHERE id = $1`,
    [gameId, JSON.stringify(state), state.status, new Date(state.lastActivityAt)],
  );
}

export async function notify(deps: GameDeps, accountId: string | null | undefined, gameId: string, kind: GameNotificationKind) {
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

/** Wie viele laufende oder wartende Partien ein Konto hat und wie viele es haben darf (Admins beliebig viele). */
async function gameLoad(deps: GameDeps, tx: Queryable, accountId: string): Promise<{ isGuest: boolean; count: number; limit: number }> {
  const { rows } = await tx.query<{ is_guest: boolean; is_admin: boolean }>('SELECT is_guest, is_admin FROM accounts WHERE id = $1', [accountId]);
  if (!rows[0]) throw new GameError('forbidden', 'Konto nicht gefunden');
  const { is_guest: isGuest, is_admin: isAdmin } = rows[0];
  const count = await tx.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM games
      WHERE status IN ('waiting', 'active') AND (player0_id = $1 OR player1_id = $1)`,
    [accountId],
  );
  return {
    isGuest,
    count: count.rows[0]?.n ?? 0,
    limit: isAdmin ? Infinity : isGuest ? cfg(deps).maxActiveGamesGuest : cfg(deps).maxActiveGamesRegistered,
  };
}

export async function assertBelowGameLimit(deps: GameDeps, tx: Queryable, accountId: string): Promise<void> {
  const { isGuest, count, limit } = await gameLoad(deps, tx, accountId);
  if (count < limit) return;
  if (isGuest) {
    throw new GameError(
      'limit_reached',
      'Als Gast kannst du höchstens {limit} Partien gleichzeitig spielen. Verknüpfe dein Konto mit deiner E-Mail-Adresse, dann sind es {more}.',
      { limit, more: cfg(deps).maxActiveGamesRegistered },
    );
  }
  throw new GameError('limit_reached', 'Du kannst höchstens {limit} Partien gleichzeitig spielen.', { limit });
}

export async function isBlocked(tx: Queryable, a: string, b: string): Promise<boolean> {
  const { rowCount } = await tx.query(
    `SELECT 1 FROM blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
    [a, b],
  );
  return rowCount > 0;
}

/** Ein Spieler blockiert einen anderen: Beide bekommen sich nicht mehr als Gegner und sind keine Freunde mehr. */
export async function blockAccount(deps: GameDeps, blockerId: string, targetId: string): Promise<void> {
  if (blockerId === targetId) throw new GameError('rule_violation', 'Du kannst dich nicht selbst blockieren');
  await deps.db.transaction(async (tx) => {
    await tx.query(
      'INSERT INTO blocks (blocker_id, blocked_id, created_at) SELECT $1, id, $3 FROM accounts WHERE id = $2 ON CONFLICT DO NOTHING',
      [blockerId, targetId, nowOf(deps)],
    );
    await tx.query(
      'DELETE FROM friends WHERE (account_id = $1 AND friend_id = $2) OR (account_id = $2 AND friend_id = $1)',
      [blockerId, targetId],
    );
    // Auch offene Clubeinladungen zwischen beiden enden, und zwar endgültig: Aufheben bringt sie nicht zurück.
    await tx.query(
      `DELETE FROM club_invitations
        WHERE declined_at IS NULL AND ((inviter_id = $1 AND invitee_id = $2) OR (inviter_id = $2 AND invitee_id = $1))`,
      [blockerId, targetId],
    );
  });
}

export async function isFriend(tx: Queryable, accountId: string, friendId: string | null): Promise<boolean> {
  if (!friendId) return false;
  const { rowCount } = await tx.query('SELECT 1 FROM friends WHERE account_id = $1 AND friend_id = $2', [accountId, friendId]);
  return rowCount > 0;
}

export async function unblockAccount(deps: GameDeps, blockerId: string, targetId: string): Promise<void> {
  await deps.db.query('DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2', [blockerId, targetId]);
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

// Persönlicher Einladungslink: gehört einem Spieler, läuft nie ab, beliebig oft nutzbar.
// Jeder Beitritt startet eine neue Freundespartie gegen den Besitzer. Codes einzelner wartender
// Partien (`games.invite_code`, siehe `createFriendGame`) gelten daneben weiter, bis sie verfallen.

/**
 * Liefert den persönlichen Einladungscode des Spielers und legt ihn beim ersten Mal an.
 * `language` ist die Sprache der Fragen für Partien über den Link; sie folgt dem Besitzer.
 */
export async function getInviteLink(deps: GameDeps, accountId: string, language?: string | null): Promise<{ inviteCode: string }> {
  const lang = gameLanguage(deps, language);
  return deps.db.transaction(async (tx) => {
    const { rows } = await tx.query<{ code: string }>(
      `SELECT code FROM invite_links WHERE account_id = $1 ORDER BY created_at, code LIMIT 1`,
      [accountId],
    );
    if (rows[0]) {
      await tx.query('UPDATE invite_links SET language = $2 WHERE account_id = $1', [accountId, lang]);
      return { inviteCode: rows[0].code };
    }
    const inviteCode = randomBytes(9).toString('base64url');
    await tx.query(
      'INSERT INTO invite_links (code, account_id, language, created_at) VALUES ($1, $2, $3, $4)',
      [inviteCode, accountId, lang, nowOf(deps)],
    );
    return { inviteCode };
  });
}

interface PersonalInvite {
  owner: OpponentInfo;
  language: string;
}

async function findPersonalInvite(tx: Queryable, code: string, today: string): Promise<PersonalInvite | null> {
  const { rows } = await tx.query<{ language: string; id: string; nickname: string; avatar: string | null; is_guest: boolean }>(
    `SELECT l.language, a.id, a.nickname, a.avatar, a.is_guest, ${flameColumns('a')}
       FROM invite_links l JOIN accounts a ON a.id = l.account_id
      WHERE l.code = $1 AND a.deleted_at IS NULL`,
    [code],
  );
  const r = rows[0];
  return r ? { language: r.language, owner: { id: r.id, nickname: r.nickname, avatar: r.avatar, flame: flameOf(r, today), isGuest: r.is_guest } } : null;
}

export interface Player {
  id: string;
  nickname: string;
}

/**
 * Startet sofort eine Freundespartie: `starter` ist zuerst dran, `actor` hat sie ausgelöst (einer der beiden).
 * Läuft zwischen beiden schon eine Freundespartie, geht es dorthin statt in eine zweite (`started: false`).
 */
export async function startFriendGameNow(
  deps: GameDeps,
  starter: Player,
  second: Player,
  actor: string,
  language: string,
  /** `rematchOf`: Ausgangspartie einer Revanche; `clubId`: aus diesem Club gestartet. */
  origin: { rematchOf?: string; clubId?: string } = {},
): Promise<{ gameId: string; started: boolean }> {
  const now = nowOf(deps);
  if (starter.id === second.id) throw new GameError('self_join', 'Du kannst nicht gegen dich selbst spielen');
  const other = actor === starter.id ? second : starter;
  return deps.db.transaction(async (tx) => {
    // Beide Konten sperren, damit zwei gleichzeitige Klicks nicht zwei Partien anlegen.
    await tx.query('SELECT id FROM accounts WHERE id IN ($1, $2) ORDER BY id FOR UPDATE', [starter.id, second.id]);
    if (await isBlocked(tx, starter.id, second.id)) throw new GameError('blocked', 'Diese Partie ist nicht möglich');
    const running = await tx.query<{ id: string }>(
      `SELECT id FROM games
        WHERE mode = 'friend' AND status = 'active'
          AND ((player0_id = $1 AND player1_id = $2) OR (player0_id = $2 AND player1_id = $1))
        ORDER BY created_at DESC, id LIMIT 1`,
      [starter.id, second.id],
    );
    if (running.rows[0]) return { gameId: running.rows[0].id, started: false };
    await assertBelowGameLimit(deps, tx, actor);
    const otherLoad = await gameLoad(deps, tx, other.id);
    if (otherLoad.count >= otherLoad.limit) {
      throw new GameError('limit_reached', '{name} spielt gerade zu viele Partien gleichzeitig. Versuche es später noch einmal.', {
        name: other.nickname,
      });
    }
    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO games (mode, status, player0_id, language, rematch, rematch_of, club_challenge, club_id, last_activity_at, created_at)
       VALUES ('friend', 'waiting', $1, $2, $4, $5, $6, $7, $3, $3) RETURNING id`,
      [starter.id, language, now, !!origin.rematchOf, origin.rematchOf ?? null, !!origin.clubId, origin.clubId ?? null],
    );
    const game = await loadGame(tx, rows[0]!.id, true);
    await startGame(deps, tx, game, starter.id, second.id, now);
    return { gameId: game.id, started: true };
  });
}

/**
 * Revanche: startet sofort eine neue Freundespartie gegen den Gegner einer beendeten Partie, in derselben
 * Sprache. Wer sie auslöst, ist zuerst dran; der Gegner erfährt es mit „Du bist dran“, sobald er spielen kann.
 */
export async function startRematch(deps: GameDeps, gameId: string, accountId: string): Promise<{ gameId: string }> {
  const game = await loadGame(deps.db, gameId);
  const slot = slotFor(game, accountId);
  if (game.status === 'waiting') throw new GameError('invalid_state', 'Die Partie hat noch nicht begonnen');
  if (game.status === 'active') throw new GameError('invalid_state', 'Die Partie läuft bereits');
  const me = await loadOpponent(deps.db, accountId, todayOf(deps));
  const opponent = await loadOpponent(deps.db, slot === 0 ? game.player1_id : game.player0_id, todayOf(deps));
  if (!me || !opponent) throw new GameError('not_found', 'Dein Gegner hat kein Konto mehr');
  const { gameId: next } = await startFriendGameNow(deps, me, opponent, accountId, game.language, { rematchOf: game.id });
  return { gameId: next };
}

/** Wie viele Fragen der Spieler in der Partie schon beantwortet hat. */
const answeredBy = (state: GameState, slot: Slot): number => state.rounds.reduce((n, r) => n + r.answers[slot].length, 0);

/** Revanche oder Herausforderung aus einem Club: die Partien, die der Eingeladene ablehnen kann. */
const declinable = (game: GameRow): boolean => game.rematch || game.club_challenge;

/** Ob der Spieler noch ablehnen darf: eingeladen, Partie läuft, selbst noch keine Frage beantwortet. */
function canDecline(game: GameRow, slot: Slot): boolean {
  return declinable(game) && game.status === 'active' && slot === 1 && !!game.state && answeredBy(game.state, slot) === 0;
}

/**
 * Bricht eine laufende Partie ab: kein Sieger, keine Abrechnung. `lapsed` heißt durch Verfall,
 * sonst durch eine abgelehnte Revanche. Die Zeile muss gesperrt sein.
 */
async function cancelGame(tx: Queryable, gameId: string, now: Date, lapsed: boolean): Promise<void> {
  await tx.query(`UPDATE games SET status = 'cancelled', lapsed = $3, last_activity_at = $2, finished_at = $2 WHERE id = $1`, [
    gameId,
    now,
    lapsed,
  ]);
}

/**
 * Der Eingeladene lehnt eine Revanche ab. Die Partie ist damit abgebrochen: Sie geht in keine Statistik ein
 * und zählt nicht zum Partie-Limit. Was der Einladende schon beantwortet hat, bleibt in der Fragenstatistik.
 * Angenommen ist die Revanche, sobald der Eingeladene eine Frage beantwortet hat; dann geht nur noch Aufgeben.
 */
export async function declineRematch(deps: GameDeps, gameId: string, accountId: string): Promise<GameDetail> {
  const now = nowOf(deps);
  await deps.db.transaction(async (tx) => {
    const game = await loadGame(tx, gameId, true);
    const slot = slotFor(game, accountId);
    if (!declinable(game) || game.status !== 'active') throw new GameError('invalid_state', 'Das ist keine offene Revanche');
    if (slot !== 1) throw new GameError('forbidden', 'Nur der Eingeladene kann die Revanche ablehnen');
    if (!canDecline(game, slot)) {
      const message = game.rematch ? 'Du hast die Revanche schon angenommen' : 'Du hast die Herausforderung schon angenommen';
      throw new GameError('invalid_state', message);
    }
    await cancelGame(tx, gameId, now, false);
  });
  return getGame(deps, gameId, accountId);
}

export interface InviteInfo {
  /** Wartende Partie hinter dem Link; `null` beim persönlichen Link, der erst beim Beitritt eine anlegt. */
  gameId: string | null;
  creator: OpponentInfo;
  expired: boolean;
  /** Sprache der Fragen in dieser Partie. */
  language: string;
}

/** Vorschau für den Einladungslink; verlangt kein Konto. */
export async function getInvite(deps: GameDeps, inviteCode: string): Promise<InviteInfo> {
  const personal = await findPersonalInvite(deps.db, inviteCode, todayOf(deps));
  if (personal) return { gameId: null, creator: personal.owner, expired: false, language: personal.language };
  const { rows } = await deps.db.query<{
    id: string;
    created_at: Date;
    id2: string;
    nickname: string;
    avatar: string | null;
    is_guest: boolean;
    language: string;
  }>(
    `SELECT g.id, g.created_at, g.language, a.id AS id2, a.nickname, a.avatar, a.is_guest, ${flameColumns('a')}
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
    creator: { id: row.id2, nickname: row.nickname, avatar: row.avatar, flame: flameOf(row, todayOf(deps)), isGuest: row.is_guest },
  };
}

/** So lange gilt die gemerkte Liste spielbarer Kategorien. */
export const CATEGORY_CACHE_MS = 60_000;
/** Je Serverinstanz und Sprache (samt Mindestmenge) die zuletzt gezählten spielbaren Kategorien. */
const categoryCache = new WeakMap<GameDeps, Map<string, { at: number; ids: string[] }>>();

/**
 * Kategorien, die spielbar sind (siehe `questions/playable.ts`). Jeder Partiestart braucht sie, und das
 * Zählen geht über alle Fragen der Sprache, deshalb gilt das Ergebnis `CATEGORY_CACHE_MS` lang: Eine neu
 * freigegebene oder gesperrte Frage wirkt sich erst danach auf die Auswahl aus. Reicht es noch für keine
 * Partie (neue Datenbank während der Erstbefüllung), wird nichts gemerkt.
 */
async function playableCategories(deps: GameDeps, tx: Queryable, language: string): Promise<string[]> {
  const min = cfg(deps).minQuestionsPerCategory;
  const key = `${language}|${min}`;
  const at = nowOf(deps).getTime();
  let cache = categoryCache.get(deps);
  if (!cache) categoryCache.set(deps, (cache = new Map()));
  const hit = cache.get(key);
  if (hit && at >= hit.at && at - hit.at < CATEGORY_CACHE_MS) return hit.ids;
  const ids = await playableCategoryIds(tx, language, min, new Date(at));
  if (ids.length >= GAME_CONFIG.categoryChoices) cache.set(key, { at, ids });
  return ids;
}

/** Kategorien, deren Fragetyp die zuletzt benutzte Oberfläche eines der beiden Spieler nicht darstellen kann. */
async function categoriesBeyond(tx: Queryable, players: [string, string]): Promise<Set<string>> {
  const { rows } = await tx.query<{ id: string }>(
    `SELECT DISTINCT c.id FROM categories c JOIN accounts a ON a.id IN ($1, $2)
      WHERE NOT (c.question_type = ANY(a.question_types))`,
    players,
  );
  return new Set(rows.map((r) => r.id));
}

/** Weist eine Oberfläche ab, die den Fragetyp der Kategorie nicht darstellen kann; sonst ist er das Ergebnis. */
async function assertCanShow(tx: Queryable, categoryId: string, questionTypes: readonly string[]): Promise<string> {
  const { rows } = await tx.query<{ question_type: string }>('SELECT question_type FROM categories WHERE id = $1', [categoryId]);
  if (rows[0] && !questionTypes.includes(rows[0].question_type)) {
    throw new GameError(
      'update_required',
      'Bitte aktualisiere die App, um diese Kategorie zu spielen. Im Browser genügt es, die Seite neu zu laden.',
    );
  }
  return rows[0]?.question_type ?? TEXT_QUESTION_TYPE;
}

/** Startet die Partie, sobald beide Spieler feststehen; `player0` wählt die erste Kategorie. Die Zeile muss gesperrt sein. */
export async function startGame(
  deps: GameDeps,
  tx: Queryable,
  game: GameRow,
  player0: string,
  player1: string,
  now: Date,
): Promise<GameState> {
  // Die Angebote gelten für die ganze Partie; neue Fragetypen nur, wenn beide sie darstellen können.
  const beyond = await categoriesBeyond(tx, [player0, player1]);
  const categories = (await playableCategories(deps, tx, game.language)).filter((id) => !beyond.has(id));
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
            invite_code = NULL, last_activity_at = $5
      WHERE id = $1`,
    [game.id, player0, player1, JSON.stringify(state), now],
  );
  return state;
}

/**
 * Nimmt eine Einladung an (persönlicher Link oder wartende Partie). Der Eingeladene ist gerade da und
 * beginnt sofort; der Einladende erfährt es mit „Du bist dran“, sobald er spielen kann.
 */
export async function joinFriendGame(deps: GameDeps, inviteCode: string, accountId: string): Promise<{ gameId: string }> {
  const personal = await findPersonalInvite(deps.db, inviteCode, todayOf(deps));
  if (personal) {
    const joiner = await loadOpponent(deps.db, accountId, todayOf(deps));
    if (!joiner) throw new GameError('forbidden', 'Konto nicht gefunden');
    const joined = await startFriendGameNow(deps, joiner, personal.owner, accountId, personal.language);
    return { gameId: joined.gameId };
  }
  const now = nowOf(deps);
  return deps.db.transaction(async (tx) => {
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
    // Der Beitretende wird Spieler 0 und beginnt.
    await startGame(deps, tx, game, accountId, creator, now);
    return { gameId: game.id };
  });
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

export async function loadOpponent(tx: Queryable, id: string | null, today: string): Promise<OpponentInfo | null> {
  if (!id) return null;
  const { rows } = await tx.query<{ id: string; nickname: string; avatar: string | null; is_guest: boolean }>(
    `SELECT a.id, a.nickname, a.avatar, a.is_guest, ${flameColumns('a')} FROM accounts a WHERE a.id = $1 AND a.deleted_at IS NULL`,
    [id],
  );
  const r = rows[0];
  return r ? { id: r.id, nickname: r.nickname, avatar: r.avatar, flame: flameOf(r, today), isGuest: r.is_guest } : null;
}

export async function getGame(deps: GameDeps, gameId: string, accountId: string): Promise<GameDetail> {
  const game = await loadGame(deps.db, gameId);
  const slot = slotFor(game, accountId);
  const opponentId = slot === 0 ? game.player1_id : game.player0_id;
  const cats = await deps.db.query<{ id: string; name: string }>('SELECT id, name FROM categories');
  const state = game.state;
  const opponent = await loadOpponent(deps.db, opponentId, todayOf(deps));
  const over = game.status === 'finished' || game.status === 'forfeited';
  const record = over && opponent ? (await getHeadToHeads(deps.db, accountId, [opponent.id])).get(opponent.id)! : null;
  let eloChange: number | null = null;
  if (game.elo_before && game.elo_after) eloChange = game.elo_after[slot]! - game.elo_before[slot]!;
  return {
    id: game.id,
    status: game.status,
    mode: game.mode,
    inviteCode: game.status === 'waiting' ? game.invite_code : null,
    rematch: game.rematch,
    challenge: game.club_challenge
      ? { clubName: (await deps.db.query<{ name: string }>('SELECT name FROM clubs WHERE id = $1', [game.club_id])).rows[0]?.name ?? null }
      : null,
    clubResults: over ? await getClubResults(deps.db, game.id, accountId) : [],
    mastery: over ? await getMasteryAwards(deps.db, game.id, accountId) : [],
    lapsed: game.lapsed,
    canDeclineRematch: canDecline(game, slot),
    opponent,
    opponentIsFriend: await isFriend(deps.db, accountId, opponentId),
    record,
    view: state ? toPlayerView(state, slot) : null,
    categories: Object.fromEntries(cats.rows.map((c) => [c.id, c.name])),
    eloChange,
    lastActivityAt: new Date(game.last_activity_at),
  };
}

/**
 * Der Spieler hat das Ergebnis gesehen; die Partie gilt für ihn nicht mehr als neu. Läuft sie noch oder ist sie
 * abgebrochen, ändert sich nichts.
 */
export async function markResultSeen(deps: GameDeps, gameId: string, accountId: string): Promise<void> {
  const slot = slotFor(await loadGame(deps.db, gameId), accountId);
  const column = slot === 0 ? 'result_seen0' : 'result_seen1';
  await deps.db.query(`UPDATE games SET ${column} = true WHERE id = $1 AND status IN ('finished', 'forfeited')`, [gameId]);
}

/** So viele beendete Partien nennt die Liste höchstens; laufende und wartende nennt sie alle. */
const ENDED_LIST_LIMIT = 100;

/**
 * Die eigenen Partien für die Startseite, die sie regelmäßig abfragt. Gegner kommen per JOIN in
 * derselben Abfrage, nicht einzeln pro Partie. Offene Partien werden nie abgeschnitten, sonst
 * verschwände bei Admins (ohne Partie-Limit) ein offener Zug aus der Liste.
 */
export async function listGames(deps: GameDeps, accountId: string): Promise<GameSummary[]> {
  const newSince = new Date(nowOf(deps).getTime() - cfg(deps).newResultDays * DAY);
  const { rows } = await deps.db.query<
    GameRow & { opp_id: string | null; opp_nickname: string; opp_avatar: string | null; opp_is_guest: boolean; new_result: boolean; rematched: boolean }
  >(
    `SELECT * FROM (
       SELECT ${GAME_COLUMN_NAMES.map((c) => `g.${c}`).join(', ')},
              o.id AS opp_id, o.nickname AS opp_nickname, o.avatar AS opp_avatar, o.is_guest AS opp_is_guest,
              ${flameColumns('o', 'opp_')},
              g.status IN ('waiting','active') AS open,
              g.status IN ('finished','forfeited') AND coalesce(g.finished_at > $2, false)
                AND NOT CASE WHEN g.player0_id = $1 THEN g.result_seen0 ELSE g.result_seen1 END AS new_result,
              EXISTS (SELECT 1 FROM games r WHERE r.rematch_of = g.id AND r.status <> 'cancelled') AS rematched,
              row_number() OVER (PARTITION BY g.status IN ('waiting','active') ORDER BY g.last_activity_at DESC, g.id) AS pos
         FROM games g
         LEFT JOIN accounts o ON o.deleted_at IS NULL
                             AND o.id = CASE WHEN g.player0_id = $1 THEN g.player1_id ELSE g.player0_id END
        WHERE g.player0_id = $1 OR g.player1_id = $1) x
      WHERE open OR pos <= ${ENDED_LIST_LIMIT}
      ORDER BY open DESC, last_activity_at DESC, id`,
    [accountId, newSince],
  );
  const today = todayOf(deps);
  return rows.map((game) => {
    const slot = slotFor(game, accountId);
    const state = game.state;
    const actor = state ? currentActor(state) : null;
    return {
      id: game.id,
      status: game.status,
      mode: game.mode,
      lapsed: game.lapsed,
      clubChallenge: game.club_challenge,
      rematched: game.rematched,
      inviteCode: game.status === 'waiting' ? game.invite_code : null,
      opponent: game.opp_id
        ? { id: game.opp_id, nickname: game.opp_nickname, avatar: game.opp_avatar, flame: flameOf(game, today, 'opp_'), isGuest: game.opp_is_guest }
        : null,
      myTurn: game.status === 'active' && actor?.slot === slot,
      // Eine abgebrochene Partie hat weder Stand noch Sieger.
      scores: state && game.status !== 'cancelled' ? toPlayerView(state, slot).scores : null,
      mySlot: slot,
      winner: game.status === 'cancelled' ? null : (state?.winner ?? null),
      newResult: game.new_result,
      lastActivityAt: new Date(game.last_activity_at),
    };
  });
}

// ---------------------------------------------------------------------------
// Spielzüge
//
// Jeder Zug läuft durch `move`: Partie sperren und laden, Spieler zuordnen, den Zug mit den Regeln
// aus @openquiz/core ausführen, speichern, bei Spielende abrechnen, danach benachrichtigen.
// Die Regeln selbst (wer am Zug ist, was erlaubt ist, wie lange eine Frage läuft) stehen nur in core.
// ---------------------------------------------------------------------------

type Notification = { accountId: string | null; kind: GameNotificationKind };

interface MoveContext {
  tx: Queryable;
  game: GameRow;
  slot: Slot;
  state: GameState;
  now: Date;
}

const playerId = (game: GameRow, slot: Slot): string | null => (slot === 0 ? game.player0_id : game.player1_id);

async function sendAll(deps: GameDeps, gameId: string, notifications: Notification[]): Promise<void> {
  for (const n of notifications) await notify(deps, n.accountId, gameId, n.kind);
}

/**
 * Schreibt einen Zug fest: speichert den neuen Zustand, rechnet ein Partie-Ende ab und sagt,
 * wen das betrifft. `mover` ist der Spieler, dessen Zug (oder Verfall) das war.
 */
async function commit(
  deps: GameDeps,
  tx: Queryable,
  game: GameRow,
  mover: Slot,
  before: GameState,
  after: GameState,
  now: Date,
): Promise<Notification[]> {
  if (after === before) return [];
  await saveState(tx, game.id, after);
  await recordProgress(tx, game, before, after, now);
  const opponent = playerId(game, other(mover));
  if (before.status === 'active' && after.status !== 'active') {
    await finishGame(deps, tx, game, after, now);
    return [{ accountId: opponent, kind: 'game_finished' }];
  }
  const next = currentActor(after);
  return next && next.slot !== mover ? [{ accountId: opponent, kind: 'your_turn' }] : [];
}

/** Führt einen Zug des Spielers aus. Regelverstöße aus core kommen als `GameError` heraus. */
async function move<T>(
  deps: GameDeps,
  gameId: string,
  accountId: string,
  play: (ctx: MoveContext) => Promise<{ state: GameState; value: T; after?: () => Promise<void> }>,
): Promise<T> {
  const now = nowOf(deps);
  const { value, notifications } = await deps.db.transaction(async (tx) => {
    const game = await loadGame(tx, gameId, true);
    const slot = slotFor(game, accountId);
    const state = requireState(game);
    let played: Awaited<ReturnType<typeof play>>;
    try {
      played = await play({ tx, game, slot, state, now });
    } catch (err) {
      throw err instanceof GameRuleError ? new GameError(err.kind, err.rule) : err;
    }
    const notifications = await commit(deps, tx, game, slot, state, played.state, now);
    // Nach der Abrechnung, damit ein Partie-Ende zuerst beide Konten in fester Reihenfolge sperrt.
    await played.after?.();
    return { value: played.value, notifications };
  });
  await sendAll(deps, gameId, notifications);
  return value;
}

/**
 * Freigegebene Fragen der Kategorie in der aktuellen Fassung, mit deren Zählern für das Band und ob einer
 * der Spieler sie schon gesehen hat. Gesehene Fragen werden nur für diese Kategorie geprüft: Alle gesehenen
 * Fragen eines Vielspielers zu laden, wären zehntausende Zeilen pro Kategoriewahl.
 */
async function loadPoolForCategory(
  tx: Queryable,
  language: string,
  categoryId: string,
  players: [string | null, string | null],
  now: Date,
  ordering: boolean,
): Promise<{ pool: PoolQuestion[]; expired: Set<string>; tallies: Map<string, Tally>; seen: Set<string> }> {
  const { rows } = await tx.query<{
    id: string;
    category_id: string;
    correct_index: number;
    question_type: string;
    estimate_target: number | null;
    version: number;
    answers: number | null;
    correct: number | null;
    seen: boolean;
    expired: boolean;
  }>(
    `SELECT q.id, q.category_id, v.correct_index, c.question_type, v.estimate_target, v.version, t.answers, t.correct,
            (q.expires_at <= $5) AS expired,
            EXISTS (SELECT 1 FROM seen_questions s
                     WHERE s.question_id = q.id AND s.account_id IN ($3::uuid, $4::uuid)) AS seen
       FROM questions q
       JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
       JOIN categories c ON c.id = q.category_id
       LEFT JOIN answer_tallies t ON t.question_id = q.id AND t.version = q.current_version
      WHERE q.status = 'approved' AND q.language = $1 AND q.category_id = $2
        -- Ohne richtigen Wert und Regler ließe sich eine Schätzfrage weder zeigen noch werten.
        AND (c.question_type <> $6 OR v.estimate_min IS NOT NULL)`,
    [language, categoryId, players[0], players[1], now, ESTIMATE_QUESTION_TYPE],
  );
  return {
    pool: rows.map((r) => {
      const duel = duelKindOf(r.question_type);
      return {
        id: r.id,
        categoryId: r.category_id,
        correctIndex: r.correct_index,
        version: r.version,
        ...(duel ? { duel } : {}),
        ...(duel === 'estimate' ? { target: r.estimate_target! } : {}),
        ...(ordering && { ordering }),
      };
    }),
    expired: new Set(rows.filter((r) => r.expired).map((r) => r.id)),
    tallies: new Map(rows.map((r) => [r.id, { answers: r.answers ?? 0, correct: r.correct ?? 0 }])),
    seen: new Set(rows.filter((r) => r.seen).map((r) => r.id)),
  };
}

/** Text und Antworten in der Fassung, die in dieser Partie gilt (ältere Partien: die aktuelle). */
async function loadPlayedVersion(
  tx: Queryable,
  question: PoolQuestion,
): Promise<{ text: string; answers: string[]; image: QuestionImage | null; estimate: EstimateScale | null; values: string[] | null }> {
  const { rows } = await tx.query<Record<string, any>>(
    `SELECT v.text, v.answers, v.answer_values, ${ESTIMATE_COLUMNS}, ${IMAGE_COLUMNS} FROM question_versions v ${IMAGE_JOIN}
      WHERE v.question_id = $1
        AND v.version = COALESCE($2::int, (SELECT current_version FROM questions WHERE id = $1))`,
    [question.id, question.version ?? null],
  );
  if (!rows[0]) throw new GameError('not_found', 'Frage nicht gefunden');
  const estimate = mapEstimate(rows[0]);
  return {
    text: rows[0].text,
    answers: rows[0].answers,
    image: mapImage(rows[0]),
    // Den richtigen Wert lässt nur `duelOutcome` durch, nach der Antwort.
    estimate: estimate && estimateScale(estimate),
    values: rows[0].answer_values ?? null,
  };
}

export async function chooseCategory(
  deps: GameDeps,
  gameId: string,
  accountId: string,
  categoryId: string,
  /** Was die anfragende Oberfläche darstellen kann. */
  questionTypes: readonly string[] = [TEXT_QUESTION_TYPE],
): Promise<GameDetail> {
  await move(deps, gameId, accountId, async ({ tx, game, slot, state, now }) => {
    // Zuerst die Regeln, damit ein unberechtigter Zug keine Fragen auswählt.
    checkCategoryChoice(state, slot, categoryId);
    // Sonst legte er sich auf eine Runde fest, die sein Gerät nicht spielen kann; die anderen Angebote bleiben wählbar.
    const type = await assertCanShow(tx, categoryId, questionTypes);
    const players: [string | null, string | null] = [game.player0_id, game.player1_id];
    const { pool, expired, tallies, seen } = await loadPoolForCategory(tx, game.language, categoryId, players, now, questionTypeIsOrdering(type));
    const balancing = await loadBalancing(tx);
    const used = new Set(state.rounds.flatMap((r) => r.questions.map((q) => q.id)));
    const pick = (from: readonly PoolQuestion[]) =>
      pickQuestions(from, categoryId, used, seen, rngOf(deps), GAME_CONFIG.questionsPerRound, {
        bandOf: (q) => bandOf(tallies.get(q.id), balancing.minAnswers, balancing.config),
        balancing: balancing.config,
      });
    let picked: PoolQuestion[];
    try {
      // Abgelaufene Fragen kommen nur dran, wenn eine laufende Partie sonst keine Runde mehr füllen könnte.
      try {
        picked = pick(pool.filter((q) => !expired.has(q.id)));
      } catch {
        picked = pick(pool);
      }
    } catch {
      throw new GameError('not_enough_questions', 'In dieser Kategorie sind nicht genug Fragen vorhanden');
    }
    const next = coreChooseCategory(state, slot, categoryId, picked, now.getTime());
    await tx.query(
      `INSERT INTO seen_questions (account_id, question_id, seen_at)
       SELECT p, q, $3 FROM unnest($1::uuid[]) AS p, unnest($2::uuid[]) AS q
       ON CONFLICT DO NOTHING`,
      [players.filter((p) => p !== null), picked.map((q) => q.id), now],
    );
    return { state: next, value: undefined };
  });
  return getGame(deps, gameId, accountId);
}

/**
 * Anzeige-Reihenfolge der Antworten für einen Spieler: `order[angezeigt] = gespeicherter Index`.
 * Hängt von Partie, Spieler und Frage ab und bleibt stabil, damit ein Neuladen nichts verändert. Das Geheimnis der
 * Partie verhindert, dass der Client sie nachrechnet: Bei Reihenfolge-Fragen ist die gespeicherte Folge die Lösung.
 */
export function answerDisplayOrder(
  game: Pick<GameRow, 'id' | 'shuffle_salt'>,
  slot: 0 | 1,
  roundIndex: number,
  questionIndex: number,
): number[] {
  const key = `${game.id}:${slot}:${roundIndex}:${questionIndex}`;
  const salted = game.shuffle_salt === null ? key : createHash('sha256').update(`${game.shuffle_salt}:${key}`).digest('hex');
  return answerOrder(salted, GAME_CONFIG.answersPerQuestion);
}

/**
 * Zeigt dem Spieler seine offene Frage (ohne richtige Antwort) und startet damit seine Zeit.
 * Ein erneuter Aufruf liefert dieselbe Frage mit der verbleibenden Zeit. Kann die Oberfläche den Fragetyp nicht
 * darstellen (`questionTypes`), läuft keine Zeit; der Verfall der Partie gilt wie sonst.
 */
export async function startQuestion(
  deps: GameDeps,
  gameId: string,
  accountId: string,
  questionTypes: readonly string[] = [TEXT_QUESTION_TYPE],
): Promise<QuestionForPlayer> {
  return move(deps, gameId, accountId, async ({ tx, game, slot, state, now }) => {
    const next = coreStartQuestion(state, slot, now.getTime());
    const { roundIndex, questionIndex, question } = openQuestion(next, slot);
    const categoryId = next.rounds[roundIndex]!.categoryId!;
    // Der Fehler verwirft den Zug samt gestarteter Uhr.
    await assertCanShow(tx, categoryId, questionTypes);
    const content = await loadPlayedVersion(tx, question);
    const order = answerDisplayOrder(game, slot, roundIndex, questionIndex);
    const msLeft = questionTimeLeft(next, now.getTime()) ?? 0;
    return {
      state: next,
      value: {
        questionId: question.id,
        roundIndex,
        questionIndex,
        totalQuestions: GAME_CONFIG.questionsPerRound,
        categoryId,
        text: content.text,
        // Eine Schätzfrage hat statt der Antworten einen Regler.
        answers: content.estimate ? [] : order.map((i) => content.answers[i]!),
        image: content.image && openImage(content.image),
        estimate: content.estimate,
        ordering: question.ordering ?? false,
        duel: question.duel ?? null,
        secondsLimit: GAME_CONFIG.secondsPerQuestion,
        secondsLeft: Math.round(msLeft / 100) / 10,
      },
    };
  });
}

export interface AnswerOutcome {
  correct: boolean;
  timedOut: boolean;
  /** Position der richtigen Antwort in der Anzeige-Reihenfolge des Spielers; -1 bei Reihenfolge-Fragen. */
  correctIndex: number;
  /**
   * Nur bei Reihenfolge-Fragen: die angezeigten Positionen in der richtigen Folge und je angezeigter Position der
   * Wert, nach dem sortiert wird.
   */
  solution: { order: number[]; values: string[] } | null;
  /**
   * Was der Gegner bei derselben Frage gewählt hat, umgerechnet auf die eigene Anzeige-Reihenfolge
   * (`choice: null` = seine Zeit lief ab), bei Reihenfolge-Fragen seine Folge angezeigter Positionen. `null`,
   * solange er die Frage noch nicht gespielt hat. Erst nach der eigenen Antwort bekannt, damit sie nichts verrät.
   */
  opponentAnswer: { choice: number | number[] | null } | null;
  /** Der Vergleich einer Duellfrage, sonst `null`. */
  duel: DuelOutcome | null;
  /** Titel, Quelle und Lizenz des Bilds einer Bildfrage, erst jetzt. */
  imageCredit: ImageCredit | null;
  game: GameDetail;
}

/** Was ein Spieler zu einer Duellfrage beigetragen hat. */
export interface DuelSide {
  /** `null`, solange der Punkt offen ist. */
  point: Point;
  elapsedMs: number;
  /** Nur bei Schätzfragen: der gewählte Wert, `null` ohne Antwort. */
  estimate: number | null;
}

export interface DuelOutcome {
  kind: DuelKind;
  /** Der richtige Wert einer Schätzfrage, sonst `null`. */
  target: number | null;
  mine: DuelSide;
  /** `null`, solange der Gegner die Frage nicht gespielt hat. */
  theirs: DuelSide | null;
}

/** Der Vergleich aus Sicht eines Spielers; er muss die Frage selbst beantwortet haben. */
function duelOutcome(state: GameState, roundIndex: number, questionIndex: number, slot: Slot): DuelOutcome | null {
  const round = state.rounds[roundIndex]!;
  const { duel, target } = round.questions[questionIndex]!;
  if (!duel) return null;
  const side = (s: Slot): DuelSide | null => {
    const answer = round.answers[s][questionIndex];
    if (!answer) return null;
    return { point: answerPoint(state, roundIndex, questionIndex, s), elapsedMs: answer.elapsedMs, estimate: answer.estimate ?? null };
  };
  return { kind: duel, target: target ?? null, mine: side(slot)!, theirs: side(other(slot)) };
}

/**
 * Beantwortet die gestartete Frage; `choice` ist die angezeigte Position, bei Reihenfolge-Fragen die vier
 * angezeigten Positionen in der gewählten Folge, oder `null` ohne Antwort.
 */
export async function submitAnswer(
  deps: GameDeps,
  gameId: string,
  accountId: string,
  choice: number | number[] | null,
  extra: AnswerExtra = {},
): Promise<AnswerOutcome> {
  const result = await move(deps, gameId, accountId, async ({ tx, game, slot, state, now }) => {
    const { roundIndex, questionIndex, question } = openQuestion(state, slot);
    const order = answerDisplayOrder(game, slot, roundIndex, questionIndex);
    const ordering = question.ordering ?? false;
    // Gewertet wird der gespeicherte Index oder die Nummer der Folge; Unpassendes wird zu -1, das core ablehnt.
    let stored: number | null = null;
    if (Array.isArray(choice)) stored = ordering ? orderingRank(choice.map((i) => order[i] ?? -1)) : -1;
    else if (choice !== null) stored = ordering ? -1 : (order[choice] ?? -1);
    const res = coreAnswerQuestion(state, slot, stored, now.getTime(), extra);
    const theirs = res.state.rounds[roundIndex]!.answers[other(slot)][questionIndex];
    const shown = (stored: number) =>
      ordering ? orderingFromRank(stored).map((i) => order.indexOf(i)) : order.indexOf(stored);
    const opponentAnswer = theirs ? { choice: theirs.choice === null ? null : shown(theirs.choice) } : null;
    const content = await loadPlayedVersion(tx, question);
    const imageCredit = content.image?.credit ?? null;
    // Die Einträge sind in der richtigen Folge gespeichert: Gespeicherter Index 0 ist der erste.
    const solution = ordering ? { order: order.map((_, i) => order.indexOf(i)), values: order.map((i) => content.values![i]!) } : null;
    return {
      state: res.state,
      value: {
        ...res.result,
        correctIndex: ordering ? -1 : order.indexOf(res.result.correctIndex),
        solution,
        opponentAnswer,
        duel: duelOutcome(res.state, roundIndex, questionIndex, slot),
        imageCredit,
      },
      // Nur eine selbst gewählte Antwort zählt für die Serie, ein Zeitablauf nicht.
      after: res.result.timedOut ? undefined : () => recordStreakDay(tx, accountId, now, cfg(deps).timeZone),
    };
  });
  return { ...result, game: await getGame(deps, gameId, accountId) };
}

export async function forfeitGame(deps: GameDeps, gameId: string, accountId: string): Promise<GameDetail> {
  await move(deps, gameId, accountId, async ({ slot, state, now }) => ({
    state: coreForfeit(state, slot, now.getTime()),
    value: undefined,
  }));
  return getGame(deps, gameId, accountId);
}

// ---------------------------------------------------------------------------
// Spielende: Abrechnung (die Regeln stehen in core `settleGame`)
// ---------------------------------------------------------------------------

async function loadStandings(tx: Queryable, ids: [string | null, string | null]): Promise<[PlayerStanding | null, PlayerStanding | null]> {
  const { rows } = await tx.query<{ id: string; elo: number; deleted: boolean }>(
    `SELECT id, elo, deleted_at IS NOT NULL AS deleted
       FROM accounts WHERE id IN ($1, $2) FOR UPDATE`,
    ids,
  );
  const byId = new Map(rows.map((r) => [r.id, r]));
  const standing = (id: string | null): PlayerStanding | null => {
    const r = id ? byId.get(id) : undefined;
    return r ? { elo: r.elo, deleted: r.deleted } : null;
  };
  return [standing(ids[0]), standing(ids[1])];
}

async function finishGame(deps: GameDeps, tx: Queryable, game: GameRow, state: GameState, now: Date): Promise<void> {
  const winner = state.winner === null ? null : String(state.winner);
  await tx.query(`UPDATE games SET winner = $2, finished_at = $3 WHERE id = $1`, [game.id, winner, now]);

  const ids: [string | null, string | null] = [game.player0_id, game.player1_id];
  const standings = await loadStandings(tx, ids);
  const settlement = settleGame(state, standings);
  for (const slot of [0, 1] as const) {
    const id = ids[slot];
    const player = settlement.players[slot];
    if (!id || !player) continue;
    await tx.query('UPDATE accounts SET games_played = games_played + $2 WHERE id = $1', [id, player.gamesPlayed]);
    for (const award of player.xp) await awardXp(tx, id, award.amount, award.reason, now, game.id);
    if (!standings[slot]!.deleted) await awardMastery(tx, id, game.id, now);
  }
  if (ids[0] && ids[1] && state.winner !== null) {
    await recordClubResults(tx, game.id, [ids[0], ids[1]], state.winner, now, cfg(deps).timeZone);
  }
  if (settlement.elo) {
    const { before, after } = settlement.elo;
    await tx.query('UPDATE accounts SET elo = $2 WHERE id = $1', [ids[0], after[0]]);
    await tx.query('UPDATE accounts SET elo = $2 WHERE id = $1', [ids[1], after[1]]);
    await tx.query(
      'UPDATE games SET elo_before = ARRAY[$2::int, $3::int], elo_after = ARRAY[$4::int, $5::int] WHERE id = $1',
      [game.id, before[0], before[1], after[0], after[1]],
    );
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

  // Nur Partien, bei denen `checkInactivity` etwas tun kann: fällig zur Erinnerung und noch nicht erinnert,
  // kurz vor dem Verfall und noch nicht gewarnt, oder schon verfallen. Zufallspartien ohne gemeinsame erste Runde haben
  // die kürzere Frist. `last_activity_at` folgt dem Zustand (`saveState`), der Index deckt die Bedingung.
  // Alle aktiven Partien einzeln zu sperren und zu laden, kostete mit vielen Spielern jeden Lauf viel Zeit.
  const idleSince = (hours: number) => new Date(now.getTime() - hours * HOUR);
  const { forfeitAfterHours, randomStartLapseHours, reminderAfterHours, lastCallBeforeForfeitHours, questionsPerRound } = GAME_CONFIG;
  const { rows } = await deps.db.query<{ id: string }>(
    `SELECT id FROM games
      WHERE status = 'active' AND last_activity_at <= $1
        AND (last_activity_at <= $2
             OR (last_activity_at <= $3 AND NOT coalesce((state->>'lastCallSent')::boolean, false))
             OR (last_activity_at <= $4 AND NOT coalesce((state->>'reminderSent')::boolean, false))
             OR (mode = 'random'
                 AND (jsonb_array_length(state#>'{rounds,0,answers,0}') < $6
                      OR jsonb_array_length(state#>'{rounds,0,answers,1}') < $6)
                 AND (last_activity_at <= $5 OR NOT coalesce((state->>'lastCallSent')::boolean, false))))
      ORDER BY last_activity_at, id`,
    [
      idleSince(Math.min(reminderAfterHours, randomStartLapseHours - lastCallBeforeForfeitHours)),
      idleSince(forfeitAfterHours),
      idleSince(forfeitAfterHours - lastCallBeforeForfeitHours),
      idleSince(reminderAfterHours),
      idleSince(randomStartLapseHours),
      questionsPerRound,
    ],
  );
  for (const { id } of rows) {
    const notifications = await deps.db.transaction(async (tx): Promise<Notification[]> => {
      const game = await loadGame(tx, id, true);
      if (game.status !== 'active' || !game.state) return [];
      const status = checkInactivity(game.state, now.getTime());
      if (status.kind === 'reminder') {
        await saveState(tx, game.id, markReminderSent(game.state));
        await markReminded(tx, playerId(game, status.slot), todayOf(deps));
        reminded++;
        return [{ accountId: playerId(game, status.slot), kind: 'reminder' }];
      }
      if (status.kind === 'last_call') {
        await saveState(tx, game.id, markLastCallSent(game.state));
        await markReminded(tx, playerId(game, status.slot), todayOf(deps));
        reminded++;
        return [{ accountId: playerId(game, status.slot), kind: 'last_call' }];
      }
      if (status.kind === 'expired') {
        expired++;
        return commit(deps, tx, game, status.slot, game.state, applyExpiry(game.state, now.getTime()), now);
      }
      if (status.kind === 'lapsed') {
        expired++;
        await cancelGame(tx, game.id, now, true);
        return [{ accountId: playerId(game, other(status.slot)), kind: 'game_finished' }];
      }
      return [];
    });
    await sendAll(deps, id, notifications);
  }

  const cutoff = new Date(now.getTime() - cfg(deps).inviteTtlDays * DAY);
  const removed = await deps.db.query(`DELETE FROM games WHERE status = 'waiting' AND created_at < $1`, [cutoff]);
  return { reminded, expired, invitesRemoved: removed.rowCount };
}

/**
 * Erinnert Spieler, die seit `idleReminderAfterHours` nicht da waren und am Zug sind, einmal pro Abwesenheit.
 * Auch der Zug muss so lange offen sein: Sonst folgte auf „Du bist dran“ Minuten später schon die Erinnerung.
 * Die Nachricht führt zu der Partie, die am längsten auf den Spieler wartet.
 */
export async function remindIdlePlayers(deps: GameDeps): Promise<number> {
  const now = nowOf(deps);
  const waitingSince = new Date(now.getTime() - GAME_CONFIG.idleReminderAfterHours * HOUR);
  // `last_active_at` hinkt bis zu seiner Auflösung hinterher; ohne den Aufschlag käme die Erinnerung zu früh.
  const idleSince = new Date(waitingSince.getTime() - LAST_SEEN_RESOLUTION_MS);
  const { rows } = await deps.db.query<{ account_id: string; game_id: string; player0_id: string | null; state: GameState }>(
    `SELECT a.id AS account_id, g.id AS game_id, g.player0_id, g.state
       FROM games g JOIN accounts a ON a.id = g.player0_id OR a.id = g.player1_id
      WHERE g.status = 'active' AND g.last_activity_at <= $1
        AND a.deleted_at IS NULL AND a.last_active_at <= $2
        AND (a.idle_notified_at IS NULL OR a.idle_notified_at < a.last_active_at)
        AND a.streak_warned_on IS DISTINCT FROM $3::date
      ORDER BY g.last_activity_at, g.id`,
    [waitingSince, idleSince, todayOf(deps)],
  );
  // Wer am Zug ist, steht nur in core. Je Spieler zählt die erste (am längsten wartende) Partie.
  const due = new Map<string, string>();
  for (const r of rows) {
    const myTurn = currentActor(r.state)?.slot === (r.player0_id === r.account_id ? 0 : 1);
    if (myTurn && !due.has(r.account_id)) due.set(r.account_id, r.game_id);
  }
  let reminded = 0;
  for (const [accountId, gameId] of due) {
    // Erst vermerken, dann senden, damit zwei API-Prozesse niemanden doppelt erinnern.
    const claimed = await deps.db.query(
      `UPDATE accounts SET idle_notified_at = $2, reminded_on = $3
        WHERE id = $1 AND (idle_notified_at IS NULL OR idle_notified_at < last_active_at)`,
      [accountId, now, todayOf(deps)],
    );
    if (!claimed.rowCount) continue;
    await notify(deps, accountId, gameId, 'idle');
    reminded++;
  }
  return reminded;
}

/** Merkt den Tag einer Erinnerung: An ihm gibt es keine Serien-Warnung mehr. */
async function markReminded(tx: Queryable, accountId: string | null, today: string): Promise<void> {
  if (accountId) await tx.query('UPDATE accounts SET reminded_on = $2 WHERE id = $1', [accountId, today]);
}

/**
 * Warnt am Abend, wessen Serie zu reißen droht und wer etwas dagegen tun kann: in einer Partie am Zug.
 * Höchstens einmal am Tag und nicht, wenn an dem Tag schon eine Erinnerung kam. Die Nachricht führt zu der
 * Partie, die am längsten auf den Spieler wartet.
 */
export async function warnStreaks(deps: GameDeps): Promise<number> {
  const now = nowOf(deps);
  const hour = localHour(now, cfg(deps).timeZone);
  if (hour < STREAK.warnFromHour || hour >= STREAK.warnUntilHour) return 0;
  const today = todayOf(deps);
  const { rows } = await deps.db.query<StreakRow & { account_id: string; game_id: string; player0_id: string | null; state: GameState }>(
    `SELECT a.id AS account_id, g.id AS game_id, g.player0_id, g.state,
            a.streak_days, a.last_played_on::text AS last_played_on, a.streak_shields, a.streak_bridged::text[] AS streak_bridged
       FROM games g JOIN accounts a ON a.id = g.player0_id OR a.id = g.player1_id
      WHERE g.status = 'active' AND a.deleted_at IS NULL AND a.streak_warning AND a.streak_days >= $1
        AND a.last_played_on < $2::date AND a.last_played_on >= $2::date - $3::int
        AND a.streak_warned_on IS DISTINCT FROM $2::date AND a.reminded_on IS DISTINCT FROM $2::date
      ORDER BY g.last_activity_at, g.id`,
    // Weiter zurück als alle Schutztage reichen lebt keine Serie mehr.
    [STREAK.warnFromDays, today, STREAK.maxShields + 1],
  );
  const due = new Map<string, string>();
  for (const r of rows) {
    const myTurn = currentActor(r.state)?.slot === (r.player0_id === r.account_id ? 0 : 1);
    const alive = streakStatus(streakOf(r), today).streakDays >= STREAK.warnFromDays;
    if (myTurn && alive && !due.has(r.account_id)) due.set(r.account_id, r.game_id);
  }
  let warned = 0;
  for (const [accountId, gameId] of due) {
    // Erst vermerken, dann senden, damit zwei API-Prozesse niemanden doppelt warnen.
    const claimed = await deps.db.query(
      `UPDATE accounts SET streak_warned_on = $2
        WHERE id = $1 AND streak_warned_on IS DISTINCT FROM $2::date AND reminded_on IS DISTINCT FROM $2::date`,
      [accountId, today],
    );
    if (!claimed.rowCount) continue;
    await notify(deps, accountId, gameId, 'streak');
    warned++;
  }
  return warned;
}

export interface ReviewedQuestion {
  questionId: string;
  categoryId: string;
  text: string;
  answers: string[];
  /** Nur bei Bildfragen, mit allen Angaben: Die Runde ist beantwortet. */
  image: QuestionImage | null;
  /** Nur bei Schätzfragen; Wahl und richtiger Wert stehen in `duel`. */
  estimate: EstimateScale | null;
  correctIndex: number;
  myChoice: number | null;
  correct: boolean;
  /** Wahl des Gegners in derselben (gespeicherten) Reihenfolge wie `answers`; `null`, solange er die Frage nicht gespielt hat. */
  opponentAnswer: { choice: number | null } | null;
  /** Der Vergleich einer Duellfrage, sonst `null`. */
  duel: DuelOutcome | null;
  /**
   * Nur bei Reihenfolge-Fragen: `answers` steht in der richtigen Folge, `values` dazu; `mine` und `theirs` sind die
   * gewählten Folgen (Indizes in `answers`), `null` ohne Antwort.
   */
  ordering: { values: string[]; mine: number[] | null; theirs: number[] | null } | null;
}

/**
 * Alle Fragen einer eigenen, abgeschlossenen Runde samt richtiger Antwort, damit man sie ohne Zeitdruck
 * melden oder korrigieren kann. Erst verfügbar, wenn man die ganze Runde selbst beantwortet hat.
 * Text und Antworten stammen aus der Fassung, die in der Partie galt, passend zu `correctIndex`.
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
      const content = await loadPlayedVersion(tx, q);
      const a = round.answers[slot][i]!;
      const theirs = round.answers[other(slot)][i];
      result.push({
        questionId: q.id,
        categoryId: round.categoryId!,
        text: content.text,
        answers: content.answers,
        image: content.image,
        estimate: content.estimate,
        correctIndex: q.correctIndex,
        myChoice: a.choice,
        correct: a.correct,
        opponentAnswer: theirs ? { choice: theirs.choice } : null,
        duel: duelOutcome(state, roundIndex, i, slot),
        ordering: content.values && {
          values: content.values,
          mine: a.choice === null ? null : orderingFromRank(a.choice),
          theirs: !theirs || theirs.choice === null ? null : orderingFromRank(theirs.choice),
        },
      });
    }
    return result;
  });
}
