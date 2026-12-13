import { getHeadToHeads, type HeadToHead } from '../progression/player-stats';
import { flameColumns, flameOf } from '../progression/streak';
import { gameLanguage, isBlocked, isFriend, loadOpponent, nowOf, startFriendGameNow, todayOf } from './service';
import { GameError, type GameDeps, type OpponentInfo } from './types';

// Freunde: gespeicherte Gegner, die ein Spieler direkt herausfordern kann, ohne einen Link zu schicken.
// Die Liste gehört dem, der sie anlegt; der andere muss nicht zustimmen und kann blockieren.

export interface Friend extends OpponentInfo {
  /** Laufende Freundespartie gegen diesen Freund; `null`, wenn keine läuft. */
  gameId: string | null;
  record: HeadToHead;
}

/** Freunde des Spielers nach Spitzname, mit der laufenden Freundespartie gegen jeden. Gelöschte Konten fehlen. */
export async function listFriends(deps: GameDeps, accountId: string): Promise<Friend[]> {
  const { rows } = await deps.db.query<{ id: string; nickname: string; avatar: string | null; is_guest: boolean; game_id: string | null }>(
    `SELECT a.id, a.nickname, a.avatar, a.is_guest, ${flameColumns('a')},
            (SELECT g.id FROM games g
              WHERE g.mode = 'friend' AND g.status = 'active'
                AND ((g.player0_id = $1 AND g.player1_id = a.id) OR (g.player0_id = a.id AND g.player1_id = $1))
              ORDER BY g.created_at DESC, g.id LIMIT 1) AS game_id
       FROM friends f JOIN accounts a ON a.id = f.friend_id
      WHERE f.account_id = $1 AND a.deleted_at IS NULL
      ORDER BY lower(a.nickname), a.id`,
    [accountId],
  );
  const today = todayOf(deps);
  const records = await getHeadToHeads(deps.db, accountId, rows.map((r) => r.id));
  return rows.map((r) => ({
    id: r.id,
    nickname: r.nickname,
    avatar: r.avatar,
    flame: flameOf(r, today),
    isGuest: r.is_guest,
    gameId: r.game_id,
    record: records.get(r.id)!,
  }));
}

/** Nimmt einen Gegner in die Freundesliste auf. Nur nach einer gemeinsamen Partie; doppelt ist kein Fehler. */
export async function addFriend(deps: GameDeps, accountId: string, friendId: string): Promise<void> {
  if (accountId === friendId) throw new GameError('rule_violation', 'Du kannst dich nicht selbst als Freund hinzufügen');
  await deps.db.transaction(async (tx) => {
    if (!(await loadOpponent(tx, friendId, todayOf(deps)))) throw new GameError('not_found', 'Konto nicht gefunden');
    const played = await tx.query(
      `SELECT 1 FROM games
        WHERE status IN ('active', 'finished', 'forfeited')
          AND ((player0_id = $1 AND player1_id = $2) OR (player0_id = $2 AND player1_id = $1))
        LIMIT 1`,
      [accountId, friendId],
    );
    if (played.rowCount === 0) {
      throw new GameError('forbidden', 'Als Freund hinzufügen kannst du nur Spieler, gegen die du schon gespielt hast');
    }
    if (await isBlocked(tx, accountId, friendId)) throw new GameError('blocked', 'Diesen Spieler kannst du nicht als Freund hinzufügen');
    await tx.query(
      'INSERT INTO friends (account_id, friend_id, created_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
      [accountId, friendId, nowOf(deps)],
    );
  });
}

export async function removeFriend(deps: GameDeps, accountId: string, friendId: string): Promise<void> {
  await deps.db.query('DELETE FROM friends WHERE account_id = $1 AND friend_id = $2', [accountId, friendId]);
}

/**
 * Fordert einen Freund heraus: startet sofort eine Freundespartie in der Sprache des Herausforderers,
 * der zuerst dran ist. Der Freund erfährt es mit „Du bist dran“, sobald er spielen kann.
 * Läuft schon eine Freundespartie zwischen beiden, geht es dorthin.
 */
export async function challengeFriend(
  deps: GameDeps,
  accountId: string,
  friendId: string,
  language?: string | null,
): Promise<{ gameId: string }> {
  if (!(await isFriend(deps.db, accountId, friendId))) {
    throw new GameError('not_found', 'Dieser Spieler ist nicht in deiner Freundesliste');
  }
  const me = await loadOpponent(deps.db, accountId, todayOf(deps));
  const friend = await loadOpponent(deps.db, friendId, todayOf(deps));
  if (!me) throw new GameError('forbidden', 'Konto nicht gefunden');
  if (!friend) throw new GameError('not_found', 'Dieser Spieler ist nicht in deiner Freundesliste');
  const { gameId } = await startFriendGameNow(deps, me, friend, accountId, gameLanguage(deps, language));
  return { gameId };
}
