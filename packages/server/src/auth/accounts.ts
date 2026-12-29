import { leaveAllClubs } from '../clubs/membership';
import { parseAvatar, levelFromXp, requiredLevel } from '@openquiz/core';
import type { Queryable } from '../db/types';
import type { Language } from '../messages';
import { ACCOUNT_COLUMNS, mapAccount, type Account } from './account-model';

export { getAccount, type Account } from './account-model';
import { DAY, nowOf, type AuthDeps } from './config';
import { AuthError, isUniqueViolation } from './errors';
import { generateGuestNickname, validateNickname } from './nickname';
import { consume } from './rate-limit';
import { createSession } from './sessions';

/**
 * Legt ein Konto mit automatischem Spitznamen an. Bei Namenskollision wird mit
 * einer neuen Zufallszahl wiederholt.
 */
export async function insertAccountWithGeneratedNickname(
  db: Queryable,
  email: string | null,
  now: Date,
  rng?: () => number,
  language?: Language,
): Promise<Account> {
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const { rows } = await db.query(
        `INSERT INTO accounts (nickname, email, created_at, last_seen_at, last_active_at)
         VALUES ($1, $2, $3, $3, $3) RETURNING ${ACCOUNT_COLUMNS}`,
        [generateGuestNickname(rng, language), email, now],
      );
      return mapAccount(rows[0]!);
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      // Bei Kollision des Spitznamens erneut versuchen. Eine doppelte E-Mail ist ein echter Fehler.
      if (email && String((err as { detail?: string }).detail ?? '').includes('email')) throw err;
    }
  }
  throw new Error('Kein freier Spitzname gefunden');
}

/** Gastkonto ohne E-Mail: ein Tipp, und es kann losgehen. Gibt das Konto und ein Sitzungs-Token zurück. */
export async function createGuest(
  deps: AuthDeps,
  input: { ip: string; userAgent?: string; language?: Language },
): Promise<{ account: Account; sessionToken: string }> {
  const now = nowOf(deps);
  const { db, config } = deps;
  await consume(db, `guest:ip:${input.ip}`, config.guestsPerIpPerDay, DAY, now);
  const account = await insertAccountWithGeneratedNickname(db, null, now, deps.rng, input.language);
  const sessionToken = await createSession(db, account.id, now, config.guestSessionTtlDays, input.userAgent);
  return { account, sessionToken };
}

export async function changeNickname(
  db: Queryable,
  accountId: string,
  raw: string,
  opts: { allowReserved?: boolean } = {},
): Promise<Account> {
  const nickname = validateNickname(raw, opts);
  try {
    const { rows } = await db.query(
      `UPDATE accounts SET nickname = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING ${ACCOUNT_COLUMNS}`,
      [accountId, nickname],
    );
    if (!rows[0]) throw new AuthError('unauthenticated', 'Konto nicht gefunden');
    return mapAccount(rows[0]);
  } catch (err) {
    if (isUniqueViolation(err)) throw new AuthError('nickname_taken', 'Dieser Spitzname ist schon vergeben');
    throw err;
  }
}

/**
 * Setzt den eigenen Avatar (Form `tier-farbe-zubehör`, siehe `@openquiz/core`).
 * `null` nimmt die Wahl zurück; dann zeigt das Konto wieder den aus der ID abgeleiteten Avatar.
 */
export async function changeAvatar(db: Queryable, accountId: string, avatar: string | null): Promise<Account> {
  const spec = avatar === null ? null : parseAvatar(avatar);
  if (avatar !== null && !spec) throw new AuthError('invalid_avatar', 'Diesen Avatar gibt es nicht');
  if (spec && requiredLevel(spec) > 1) {
    const { rows } = await db.query<{ xp: number }>('SELECT xp FROM accounts WHERE id = $1 AND deleted_at IS NULL', [accountId]);
    const level = requiredLevel(spec);
    if (rows[0] && levelFromXp(rows[0].xp) < level) throw new AuthError('avatar_locked', 'Dafür brauchst du Level {level}', { level });
  }
  const { rows } = await db.query(
    `UPDATE accounts SET avatar = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING ${ACCOUNT_COLUMNS}`,
    [accountId, avatar],
  );
  if (!rows[0]) throw new AuthError('unauthenticated', 'Konto nicht gefunden');
  return mapAccount(rows[0]);
}

/** Vermerkt die gezeigte Medaille. Nie höher als das erreichte Level und nie wieder tiefer. */
export async function markLevelSeen(db: Queryable, accountId: string, level: number): Promise<Account> {
  const { rows } = await db.query(
    `UPDATE accounts SET level_seen = GREATEST(level_seen, LEAST($2::int, floor(sqrt(GREATEST(xp, 0) / 50.0))::int + 1))
      WHERE id = $1 AND deleted_at IS NULL RETURNING ${ACCOUNT_COLUMNS}`,
    [accountId, level],
  );
  if (!rows[0]) throw new AuthError('unauthenticated', 'Konto nicht gefunden');
  return mapAccount(rows[0]);
}

/**
 * Löscht Gastkonten, die länger als `guestInactiveDays` nicht aktiv waren.
 * Partien bleiben für den Gegner erhalten: der Fremdschlüssel setzt den Spieler auf NULL
 * und die Oberfläche zeigt „Gelöschter Spieler".
 */
export async function cleanupInactiveGuests(deps: AuthDeps): Promise<number> {
  const cutoff = new Date(nowOf(deps).getTime() - deps.config.guestInactiveDays * DAY);
  return deps.db.transaction(async (tx) => {
    // Erst aus den Clubs: Ein Gast kann durch Nachfolge einen verwalten, und ein leerer Club soll verschwinden.
    const members = await tx.query<{ id: string }>(
      `SELECT DISTINCT a.id FROM accounts a JOIN club_members m ON m.account_id = a.id
        WHERE a.email IS NULL AND a.last_seen_at < $1 ORDER BY a.id`,
      [cutoff],
    );
    for (const { id } of members.rows) await leaveAllClubs(tx, id);
    const res = await tx.query('DELETE FROM accounts WHERE email IS NULL AND last_seen_at < $1', [cutoff]);
    return res.rowCount;
  });
}
