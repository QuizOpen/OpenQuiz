import type { Queryable } from '../db/types';
import { assertBelowGameLimit, gameLanguage, isBlocked, loadGame, nowOf, notify, startGame } from './service';
import { GameError, type GameDeps } from './types';

/** Erlaubter Elo-Abstand: startet eng und wird mit der Wartezeit des Wartenden weiter. */
export function eloWindow(waitedMs: number): number {
  return 100 + 100 * Math.floor(waitedMs / 30_000);
}

export type MatchResult = { matched: true; gameId: string } | { matched: false };

/**
 * Sucht einen Zufallsgegner. Findet sich keiner, wartet der Spieler in der Schlange und
 * fragt mit `pollMatch` nach. Wer zuerst wartete, beginnt die Partie.
 */
export async function findRandomOpponent(deps: GameDeps, accountId: string, requestedLanguage?: string | null): Promise<MatchResult> {
  const now = nowOf(deps);
  const language = gameLanguage(deps, requestedLanguage);
  const outcome = await deps.db.transaction(async (tx): Promise<{ result: MatchResult; notifyId?: string }> => {
    const me = await tx.query<{ elo: number }>('SELECT elo FROM accounts WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [accountId]);
    if (!me.rows[0]) throw new GameError('forbidden', 'Konto nicht gefunden');

    // Bereits in der Schlange: Stand zurückgeben statt doppelt einreihen.
    const existing = await tx.query<{ game_id: string | null }>(
      'SELECT game_id FROM matchmaking_queue WHERE account_id = $1',
      [accountId],
    );
    if (existing.rows[0]) {
      if (existing.rows[0].game_id) {
        await tx.query('DELETE FROM matchmaking_queue WHERE account_id = $1', [accountId]);
        return { result: { matched: true, gameId: existing.rows[0].game_id } };
      }
      return { result: { matched: false } };
    }

    await assertBelowGameLimit(deps, tx, accountId);
    const myElo = me.rows[0].elo;

    const candidates = await tx.query<{ account_id: string; elo: number; joined_at: Date }>(
      `SELECT q.account_id, q.elo, q.joined_at FROM matchmaking_queue q
        WHERE q.game_id IS NULL AND q.account_id <> $1 AND q.language = $3
          AND NOT EXISTS (SELECT 1 FROM games g WHERE g.status = 'active'
                            AND ((g.player0_id = $1 AND g.player1_id = q.account_id)
                              OR (g.player1_id = $1 AND g.player0_id = q.account_id)))
        ORDER BY abs(q.elo - $2), q.joined_at
        LIMIT 20 FOR UPDATE OF q SKIP LOCKED`,
      [accountId, myElo, language],
    );
    for (const c of candidates.rows) {
      const waited = now.getTime() - new Date(c.joined_at).getTime();
      if (Math.abs(c.elo - myElo) > eloWindow(waited)) continue;
      if (await isBlocked(tx, c.account_id, accountId)) continue;
      try {
        await assertBelowGameLimit(deps, tx, c.account_id);
      } catch {
        continue;
      }
      const gameId = await createRandomGame(deps, tx, c.account_id, accountId, language, now);
      await tx.query('UPDATE matchmaking_queue SET game_id = $2 WHERE account_id = $1', [c.account_id, gameId]);
      return { result: { matched: true, gameId }, notifyId: c.account_id };
    }

    await tx.query('INSERT INTO matchmaking_queue (account_id, elo, joined_at, language) VALUES ($1, $2, $3, $4)', [
      accountId,
      myElo,
      now,
      language,
    ]);
    return { result: { matched: false } };
  });
  if (outcome.notifyId && outcome.result.matched) {
    await notify(deps, outcome.notifyId, outcome.result.gameId, 'game_started');
  }
  return outcome.result;
}

async function createRandomGame(
  deps: GameDeps,
  tx: Queryable,
  player0: string,
  player1: string,
  language: string,
  now: Date,
): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    `INSERT INTO games (mode, status, player0_id, language, last_activity_at, created_at)
     VALUES ('random', 'waiting', $1, $2, $3, $3) RETURNING id`,
    [player0, language, now],
  );
  const game = await loadGame(tx, rows[0]!.id, true);
  await startGame(deps, tx, game, player0, player1, now);
  return game.id;
}

/** Fragt ab, ob ein Gegner gefunden wurde. Bei Erfolg verlässt der Spieler die Schlange. */
export async function pollMatch(deps: GameDeps, accountId: string): Promise<MatchResult & { waiting: boolean }> {
  return deps.db.transaction(async (tx) => {
    const { rows } = await tx.query<{ game_id: string | null }>(
      'SELECT game_id FROM matchmaking_queue WHERE account_id = $1 FOR UPDATE',
      [accountId],
    );
    const row = rows[0];
    if (!row) return { matched: false, waiting: false };
    if (!row.game_id) return { matched: false, waiting: true };
    await tx.query('DELETE FROM matchmaking_queue WHERE account_id = $1', [accountId]);
    return { matched: true, gameId: row.game_id, waiting: false };
  });
}

export async function leaveQueue(deps: GameDeps, accountId: string): Promise<void> {
  await deps.db.query('DELETE FROM matchmaking_queue WHERE account_id = $1 AND game_id IS NULL', [accountId]);
}

/** So lange sucht der Server nach einem Gegner, auch wenn der Spieler die App längst geschlossen hat. */
const SEARCH_TTL_MS = 24 * 3_600_000;
/** So lange führt die Startseite den Wartenden noch in die gefundene Partie; später steht sie nur in seiner Liste. */
const MATCH_NOTICE_MS = 10 * 60_000;

/** Beendet zu alte Suchen und vergisst längst gefundene Partien (deren Alter zählt ab der Paarung). */
export async function purgeStaleQueue(deps: GameDeps): Promise<number> {
  const now = nowOf(deps).getTime();
  const res = await deps.db.query(
    `DELETE FROM matchmaking_queue q
      WHERE (q.game_id IS NULL AND q.joined_at < $1)
         OR EXISTS (SELECT 1 FROM games g WHERE g.id = q.game_id AND g.created_at < $2)`,
    [new Date(now - SEARCH_TTL_MS), new Date(now - MATCH_NOTICE_MS)],
  );
  return res.rowCount;
}
