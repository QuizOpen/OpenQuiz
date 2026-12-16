import { randomBytes } from 'node:crypto';
import { CLUB, clubRanks, weekStart } from '@openquiz/core';
import { checkName, type NameProblem } from '../auth/nickname';
import type { Queryable } from '../db/types';
import { cfg, loadOpponent, nowOf, startFriendGameNow, todayOf } from '../games/service';
import { GAME_LANGUAGES, type GameDeps, type OpponentInfo } from '../games/types';
import type { Message } from '../messages';
import { flameColumns, flameOf } from '../progression/streak';
import { deleteClub, removeMembership } from './membership';
import { ClubError, type ClubDetail, type ClubInvite, type ClubMember, type ClubSummary } from './types';

// Clubs: gründen, beitreten, verwalten und gegeneinander spielen (docs/clubs.md).
// Wer kein Mitglied ist, erfährt über einen Club nur, was der Clublink zeigt.

const newInviteCode = () => randomBytes(9).toString('base64url');

const NAME_MESSAGES: Record<NameProblem, Message> = {
  length: 'Der Clubname muss 3 bis 24 Zeichen lang sein',
  characters: 'Erlaubt sind Buchstaben, Ziffern, Leerzeichen, Punkt, Bindestrich und Unterstrich',
  letter: 'Der Clubname braucht mindestens einen Buchstaben',
  blocked: 'Dieser Clubname ist nicht erlaubt',
  reserved: 'Dieser Clubname ist reserviert',
};

/** Clubnamen folgen den Regeln der Spitznamen, dürfen aber mehrfach vorkommen. */
function clubNameOf(raw: string): string {
  const { name, problem } = checkName(raw);
  if (problem) throw new ClubError('invalid_club_name', NAME_MESSAGES[problem]);
  return name;
}

const notFound = () => new ClubError('not_found', 'Club nicht gefunden');

export async function isMember(tx: Queryable, clubId: string, accountId: string): Promise<boolean> {
  const { rowCount } = await tx.query('SELECT 1 FROM club_members WHERE club_id = $1 AND account_id = $2', [clubId, accountId]);
  return rowCount > 0;
}

/** Sperrt den Club für eine Änderung durch ein Mitglied; mit `founderOnly` nur durch den Gründer. */
export async function lockClub(tx: Queryable, clubId: string, accountId: string, founderOnly = false): Promise<void> {
  const { rows } = await tx.query<{ founder_id: string }>('SELECT founder_id FROM clubs WHERE id = $1 FOR NO KEY UPDATE', [clubId]);
  if (!rows[0] || !(await isMember(tx, clubId, accountId))) throw notFound();
  if (founderOnly && rows[0].founder_id !== accountId) {
    throw new ClubError('forbidden', 'Das darf nur, wer den Club verwaltet');
  }
}

/** Sperrt das Konto, damit zwei gleichzeitige Beitritte die Grenze je Spieler nicht umgehen. */
export async function lockAccountBelowClubLimit(tx: Queryable, accountId: string): Promise<{ isGuest: boolean }> {
  const { rows } = await tx.query<{ is_guest: boolean }>(
    'SELECT is_guest FROM accounts WHERE id = $1 AND deleted_at IS NULL FOR NO KEY UPDATE',
    [accountId],
  );
  if (!rows[0]) throw new ClubError('forbidden', 'Konto nicht gefunden');
  const count = await tx.query<{ n: number }>('SELECT count(*)::int AS n FROM club_members WHERE account_id = $1', [accountId]);
  if (count.rows[0]!.n >= CLUB.maxPerAccount) {
    throw new ClubError('limit_reached', 'Du kannst in höchstens {limit} Clubs sein.', { limit: CLUB.maxPerAccount });
  }
  return { isGuest: rows[0].is_guest };
}

/** Nimmt ein Mitglied auf; eine Einladung in diesen Club hat sich damit erledigt, auf welchem Weg es auch kommt. */
export async function addMember(tx: Queryable, clubId: string, accountId: string, now: Date): Promise<void> {
  await tx.query('INSERT INTO club_members (club_id, account_id, joined_at) VALUES ($1, $2, $3)', [clubId, accountId, now]);
  await tx.query('DELETE FROM club_invitations WHERE club_id = $1 AND invitee_id = $2', [clubId, accountId]);
}

export async function createClub(
  deps: GameDeps,
  accountId: string,
  input: { name: string; language: string },
): Promise<{ clubId: string }> {
  const name = clubNameOf(input.name);
  if (!(GAME_LANGUAGES as readonly string[]).includes(input.language)) {
    throw new ClubError('rule_violation', 'Diese Sprache gibt es nicht');
  }
  const now = nowOf(deps);
  return deps.db.transaction(async (tx) => {
    const { isGuest } = await lockAccountBelowClubLimit(tx, accountId);
    if (isGuest) throw new ClubError('forbidden', 'Zum Gründen eines Clubs brauchst du ein gesichertes Konto');
    const { rows } = await tx.query<{ id: string }>(
      'INSERT INTO clubs (name, language, invite_code, founder_id, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [name, input.language, newInviteCode(), accountId, now],
    );
    await addMember(tx, rows[0]!.id, accountId, now);
    return { clubId: rows[0]!.id };
  });
}

/** Die Clubs des Spielers in Beitrittsreihenfolge, mit seinem Stand dieser Woche. */
export async function listClubs(deps: GameDeps, accountId: string): Promise<ClubSummary[]> {
  const { rows } = await deps.db.query<{ id: string; name: string; language: string; account_id: string; points: number }>(
    `SELECT c.id, c.name, c.language, m.account_id, COALESCE(SUM(r.points), 0)::int AS points
       FROM club_members mine
       JOIN clubs c ON c.id = mine.club_id
       JOIN club_members m ON m.club_id = c.id
       LEFT JOIN club_results r ON r.club_id = c.id AND r.account_id = m.account_id AND r.finished_at >= $2
      WHERE mine.account_id = $1
      GROUP BY c.id, mine.joined_at, m.account_id
      ORDER BY mine.joined_at, c.id, m.account_id`,
    [accountId, weekStart(nowOf(deps), cfg(deps).timeZone)],
  );
  const clubs = new Map<string, { name: string; language: string; points: number[]; mine: number }>();
  for (const r of rows) {
    const club = clubs.get(r.id) ?? { name: r.name, language: r.language, points: [], mine: 0 };
    club.points.push(r.points);
    if (r.account_id === accountId) club.mine = r.points;
    clubs.set(r.id, club);
  }
  return [...clubs].map(([id, c]) => ({
    id,
    name: c.name,
    language: c.language,
    memberCount: c.points.length,
    weekPoints: c.mine,
    weekRank: c.mine > 0 ? c.points.filter((p) => p > c.mine).length + 1 : null,
  }));
}

/** Platz je Mitglied in einer Rangliste (`key`). */
function ranksBy<T extends { id: string }>(members: T[], key: (m: T) => number): Map<string, number | null> {
  const sorted = [...members].sort((a, b) => key(b) - key(a));
  const ranks = clubRanks(sorted.map(key));
  return new Map(sorted.map((m, i) => [m.id, ranks[i]!]));
}

export async function getClub(deps: GameDeps, clubId: string, accountId: string): Promise<ClubDetail> {
  const club = await deps.db.query<{ name: string; language: string; invite_code: string; founder_id: string }>(
    `SELECT c.name, c.language, c.invite_code, c.founder_id FROM clubs c
       JOIN club_members m ON m.club_id = c.id AND m.account_id = $2
      WHERE c.id = $1`,
    [clubId, accountId],
  );
  if (!club.rows[0]) throw notFound();
  const { name, language, invite_code: inviteCode, founder_id: founderId } = club.rows[0];

  const week = weekStart(nowOf(deps), cfg(deps).timeZone);
  const lastWeek = weekStart(new Date(week.getTime() - 1), cfg(deps).timeZone);
  const { rows } = await deps.db.query<Record<string, any>>(
    `SELECT a.id, a.nickname, a.avatar, a.is_guest, ${flameColumns('a')},
            COALESCE(SUM(r.points), 0)::int AS total,
            COALESCE(SUM(r.points) FILTER (WHERE r.finished_at >= $3), 0)::int AS week,
            COALESCE(SUM(r.points) FILTER (WHERE r.finished_at >= $4 AND r.finished_at < $3), 0)::int AS last_week,
            (SELECT g.id FROM games g
              WHERE g.mode = 'friend' AND g.status = 'active'
                AND ((g.player0_id = $2 AND g.player1_id = a.id) OR (g.player0_id = a.id AND g.player1_id = $2))
              ORDER BY g.created_at DESC, g.id LIMIT 1) AS game_id,
            EXISTS (SELECT 1 FROM blocks b
                     WHERE (b.blocker_id = $2 AND b.blocked_id = a.id) OR (b.blocker_id = a.id AND b.blocked_id = $2)) AS blocked
       FROM club_members m
       JOIN accounts a ON a.id = m.account_id
       LEFT JOIN club_results r ON r.club_id = m.club_id AND r.account_id = m.account_id
      WHERE m.club_id = $1
      GROUP BY a.id, m.joined_at
      ORDER BY m.joined_at, a.id`,
    [clubId, accountId, week, lastWeek],
  );
  const today = todayOf(deps);
  const info = (r: Record<string, any>): OpponentInfo => ({
    id: r.id,
    nickname: r.nickname,
    avatar: r.avatar,
    flame: flameOf(r, today),
    isGuest: r.is_guest,
  });
  const weekRanks = ranksBy(rows as { id: string; week: number }[], (r) => r.week);
  const totalRanks = ranksBy(rows as { id: string; total: number }[], (r) => r.total);
  const members: ClubMember[] = rows.map((r) => ({
    ...info(r),
    isMe: r.id === accountId,
    isFounder: r.id === founderId,
    gameId: r.id === accountId ? null : r.game_id,
    canChallenge: r.id !== accountId && !r.blocked,
    weekPoints: r.week,
    weekRank: weekRanks.get(r.id)!,
    totalPoints: r.total,
    totalRank: totalRanks.get(r.id)!,
  }));
  const best = Math.max(0, ...rows.map((r) => r.last_week as number));
  return {
    id: clubId,
    name,
    language,
    isFounder: founderId === accountId,
    inviteCode,
    members,
    lastWeek: best > 0 ? { points: best, winners: rows.filter((r) => r.last_week === best).map(info) } : null,
  };
}

export async function renameClub(deps: GameDeps, clubId: string, accountId: string, rawName: string): Promise<void> {
  const name = clubNameOf(rawName);
  await deps.db.transaction(async (tx) => {
    await lockClub(tx, clubId, accountId, true);
    await tx.query('UPDATE clubs SET name = $2 WHERE id = $1', [clubId, name]);
  });
}

export async function dissolveClub(deps: GameDeps, clubId: string, accountId: string): Promise<void> {
  await deps.db.transaction(async (tx) => {
    await lockClub(tx, clubId, accountId, true);
    await deleteClub(tx, clubId);
  });
}

const replaceInviteCode = (tx: Queryable, clubId: string) =>
  tx.query('UPDATE clubs SET invite_code = $2 WHERE id = $1', [clubId, newInviteCode()]);

export async function renewClubLink(deps: GameDeps, clubId: string, accountId: string): Promise<void> {
  await deps.db.transaction(async (tx) => {
    await lockClub(tx, clubId, accountId, true);
    await replaceInviteCode(tx, clubId);
  });
}

/**
 * Selbst austreten oder, als Gründer, jemanden entfernen. Beim Entfernen wird der Clublink erneuert, damit der alte
 * nicht wieder hineinführt.
 */
export async function removeClubMember(deps: GameDeps, clubId: string, accountId: string, memberId: string): Promise<void> {
  const leaving = accountId === memberId;
  await deps.db.transaction(async (tx) => {
    await lockClub(tx, clubId, accountId, !leaving);
    if (!leaving) {
      if (!(await isMember(tx, clubId, memberId))) throw new ClubError('not_found', 'Dieser Spieler ist nicht in diesem Club');
      await replaceInviteCode(tx, clubId);
    }
    await removeMembership(tx, clubId, memberId);
  });
}

async function findByCode(tx: Queryable, code: string, lock = false) {
  const { rows } = await tx.query<{ id: string; name: string; language: string }>(
    `SELECT id, name, language FROM clubs WHERE invite_code = $1 ${lock ? 'FOR NO KEY UPDATE' : ''}`,
    [code],
  );
  if (!rows[0]) throw new ClubError('not_found', 'Dieser Clublink gilt nicht mehr');
  return rows[0];
}

export const memberCount = async (tx: Queryable, clubId: string): Promise<number> =>
  (await tx.query<{ n: number }>('SELECT count(*)::int AS n FROM club_members WHERE club_id = $1', [clubId])).rows[0]!.n;

export async function assertNotFull(tx: Queryable, clubId: string): Promise<void> {
  if ((await memberCount(tx, clubId)) >= CLUB.maxMembers) throw new ClubError('limit_reached', 'Dieser Club ist voll.');
}

export async function getClubInvite(deps: GameDeps, code: string, viewerId: string | null): Promise<ClubInvite> {
  const club = await findByCode(deps.db, code);
  const count = await memberCount(deps.db, club.id);
  const member = viewerId ? await isMember(deps.db, club.id, viewerId) : false;
  return {
    name: club.name,
    language: club.language,
    memberCount: count,
    full: count >= CLUB.maxMembers,
    clubId: member ? club.id : null,
  };
}

/** Tritt ohne Freigabe bei; wer schon Mitglied ist, bekommt nur den Club genannt. */
export async function joinClub(deps: GameDeps, code: string, accountId: string): Promise<{ clubId: string }> {
  const now = nowOf(deps);
  return deps.db.transaction(async (tx) => {
    const club = await findByCode(tx, code, true);
    if (await isMember(tx, club.id, accountId)) return { clubId: club.id };
    await assertNotFull(tx, club.id);
    await lockAccountBelowClubLimit(tx, accountId);
    await addMember(tx, club.id, accountId, now);
    return { clubId: club.id };
  });
}

/**
 * Fordert ein Mitglied heraus: startet sofort eine Freundespartie in der Clubsprache, der Herausforderer beginnt.
 * Läuft zwischen beiden schon eine Freundespartie, geht es dorthin.
 */
export async function challengeClubMember(
  deps: GameDeps,
  clubId: string,
  accountId: string,
  memberId: string,
): Promise<{ gameId: string }> {
  const club = await deps.db.query<{ language: string }>(
    `SELECT c.language FROM clubs c JOIN club_members m ON m.club_id = c.id AND m.account_id = $2 WHERE c.id = $1`,
    [clubId, accountId],
  );
  if (!club.rows[0]) throw notFound();
  const me = await loadOpponent(deps.db, accountId, todayOf(deps));
  const member = (await isMember(deps.db, clubId, memberId)) ? await loadOpponent(deps.db, memberId, todayOf(deps)) : null;
  if (!me) throw new ClubError('forbidden', 'Konto nicht gefunden');
  if (!member) throw new ClubError('not_found', 'Dieser Spieler ist nicht in diesem Club');
  const { gameId } = await startFriendGameNow(deps, me, member, accountId, club.rows[0].language, { clubId });
  return { gameId };
}
