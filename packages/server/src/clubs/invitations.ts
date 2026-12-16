import { CLUB } from '@openquiz/core';
import { consume } from '../auth/rate-limit';
import type { Queryable } from '../db/types';
import { isBlocked, isFriend, nowOf, todayOf } from '../games/service';
import type { GameDeps } from '../games/types';
import { flameColumns, flameOf } from '../progression/streak';
import { addMember, assertNotFull, isMember, lockAccountBelowClubLimit, lockClub, memberCount } from './service';
import { ClubError, type ClubInvitation, type InvitableClub } from './types';

// Clubeinladungen: Ein Mitglied lädt einen Freund in seinen Club ein, beitreten muss der Freund selbst.
// Freundschaften sind einseitig; ohne das Annehmen könnte jeder frühere Gegner einen in seinen Club setzen.

const DAY_MS = 86_400_000;

const notAFriend = () => new ClubError('not_found', 'Dieser Spieler ist nicht in deiner Freundesliste');
const invitationGone = () => new ClubError('not_found', 'Diese Einladung gilt nicht mehr');

/** Die Clubs des Spielers in Beitrittsreihenfolge, je mit dem, was er dort mit diesem Freund tun kann. */
export async function listInvitableClubs(deps: GameDeps, accountId: string, friendId: string): Promise<InvitableClub[]> {
  if (!(await isFriend(deps.db, accountId, friendId))) throw notAFriend();
  const { rows } = await deps.db.query<{ id: string; name: string; member: boolean; invited: boolean; members: number }>(
    `SELECT c.id, c.name,
            EXISTS (SELECT 1 FROM club_members m WHERE m.club_id = c.id AND m.account_id = $2) AS member,
            EXISTS (SELECT 1 FROM club_invitations i WHERE i.club_id = c.id AND i.invitee_id = $2) AS invited,
            (SELECT count(*)::int FROM club_members m WHERE m.club_id = c.id) AS members
       FROM club_members mine JOIN clubs c ON c.id = mine.club_id
      WHERE mine.account_id = $1
      ORDER BY mine.joined_at, c.id`,
    [accountId, friendId],
  );
  // Eine abgelehnte Einladung zählt als „eingeladen“: Der Einladende erfährt von der Absage nichts.
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    state: r.member ? 'member' : r.invited ? 'invited' : r.members >= CLUB.maxMembers ? 'full' : 'invitable',
  }));
}

/**
 * Lädt einen Freund in einen Club ein, in dem man selbst Mitglied ist. Gibt es für ihn dort schon eine Einladung,
 * ob offen oder abgelehnt, ändert sich nichts.
 */
export async function inviteToClub(deps: GameDeps, clubId: string, accountId: string, friendId: string): Promise<void> {
  const now = nowOf(deps);
  const invitationId = await deps.db.transaction(async (tx) => {
    await lockClub(tx, clubId, accountId);
    if (!(await isFriend(tx, accountId, friendId)) || (await isBlocked(tx, accountId, friendId))) throw notAFriend();
    const friend = await tx.query('SELECT 1 FROM accounts WHERE id = $1 AND deleted_at IS NULL', [friendId]);
    if (friend.rowCount === 0) throw notAFriend();
    if (await isMember(tx, clubId, friendId)) throw new ClubError('invalid_state', 'Dieser Spieler ist schon in diesem Club');
    await assertNotFull(tx, clubId);
    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO club_invitations (club_id, inviter_id, invitee_id, created_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (club_id, invitee_id) DO NOTHING RETURNING id`,
      [clubId, accountId, friendId, now],
    );
    return rows[0]?.id ?? null;
  });
  if (invitationId) await notifyInvitee(deps, accountId, friendId, invitationId);
}

/**
 * Meldet eine neue Einladung, von derselben Person höchstens einmal am Tag: Sonst ließen sich mit neuen Clubs oder
 * Austritt und Wiedereintritt beliebig viele Benachrichtigungen an jemanden auslösen, der nie zugestimmt hat.
 */
async function notifyInvitee(deps: GameDeps, inviterId: string, inviteeId: string, invitationId: string): Promise<void> {
  if (!deps.notifier) return;
  try {
    await consume(deps.db, `club-invitation:${inviterId}:${inviteeId}`, 1, DAY_MS, nowOf(deps));
    await deps.notifier.notify({ accountId: inviteeId, kind: 'club_invitation', invitationId });
  } catch {
    // Heute schon gemeldet, oder die Benachrichtigung scheiterte: Die Einladung steht trotzdem auf der Startseite.
  }
}

/** Offene Einladungen an den Spieler, die älteste zuerst. */
export async function listClubInvitations(deps: GameDeps, accountId: string): Promise<ClubInvitation[]> {
  const { rows } = await deps.db.query<Record<string, any>>(
    `SELECT i.id AS invitation_id, c.name, c.language,
            (SELECT count(*)::int FROM club_members m WHERE m.club_id = c.id) AS members,
            a.id, a.nickname, a.avatar, a.is_guest, ${flameColumns('a')}
       FROM club_invitations i
       JOIN clubs c ON c.id = i.club_id
       JOIN accounts a ON a.id = i.inviter_id AND a.deleted_at IS NULL
      WHERE i.invitee_id = $1 AND i.declined_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM blocks b
                         WHERE (b.blocker_id = $1 AND b.blocked_id = a.id) OR (b.blocker_id = a.id AND b.blocked_id = $1))
      ORDER BY i.created_at, i.id`,
    [accountId],
  );
  const today = todayOf(deps);
  return rows.map((r) => ({
    id: r.invitation_id,
    club: { name: r.name, language: r.language, memberCount: r.members, full: r.members >= CLUB.maxMembers },
    inviter: { id: r.id, nickname: r.nickname, avatar: r.avatar, flame: flameOf(r, today), isGuest: r.is_guest },
  }));
}

async function findOpen(tx: Queryable, invitationId: string, accountId: string, lock = false) {
  const { rows } = await tx.query<{ club_id: string; inviter_id: string }>(
    `SELECT club_id, inviter_id FROM club_invitations
      WHERE id = $1 AND invitee_id = $2 AND declined_at IS NULL ${lock ? 'FOR UPDATE' : ''}`,
    [invitationId, accountId],
  );
  if (!rows[0]) throw invitationGone();
  return rows[0];
}

/** Nimmt eine Einladung an. Die Grenzen je Club und je Spieler gelten jetzt, nicht schon beim Einladen. */
export async function acceptClubInvitation(deps: GameDeps, invitationId: string, accountId: string): Promise<{ clubId: string }> {
  const now = nowOf(deps);
  return deps.db.transaction(async (tx) => {
    const { club_id: clubId } = await findOpen(tx, invitationId, accountId);
    // Erst den Club sperren, dann die Einladung: in dieser Reihenfolge sperren auch Austritt und Beitritt.
    await tx.query('SELECT 1 FROM clubs WHERE id = $1 FOR NO KEY UPDATE', [clubId]);
    const { inviter_id: inviterId } = await findOpen(tx, invitationId, accountId, true);
    if (await isBlocked(tx, accountId, inviterId)) throw invitationGone();
    await assertNotFull(tx, clubId);
    await lockAccountBelowClubLimit(tx, accountId);
    await addMember(tx, clubId, accountId, now);
    return { clubId };
  });
}

/** Lehnt eine Einladung ab. Die Zeile bleibt, damit aus diesem Club niemand erneut fragt. */
export async function declineClubInvitation(deps: GameDeps, invitationId: string, accountId: string): Promise<void> {
  await deps.db.transaction(async (tx) => {
    const { rowCount } = await tx.query(
      'UPDATE club_invitations SET declined_at = $3 WHERE id = $1 AND invitee_id = $2 AND declined_at IS NULL',
      [invitationId, accountId, nowOf(deps)],
    );
    if (rowCount === 0) throw invitationGone();
    // Beim Annehmen verschwindet die Benachrichtigung mit der Einladung; hier bleibt die Zeile, also von Hand.
    await tx.query('DELETE FROM notifications WHERE club_invitation_id = $1', [invitationId]);
  });
}
