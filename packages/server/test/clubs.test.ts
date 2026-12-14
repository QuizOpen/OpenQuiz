import { CLUB } from '@openquiz/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { blockAccount, cleanupInactiveGuests, createGuest, deleteAccount, redeemLink, requestLogin } from '../src';
import {
  challengeClubMember, createClub, dissolveClub, getClub, getClubInvite, joinClub, listClubs, removeClubMember, renameClub, renewClubLink,
} from '../src/clubs';
import { declineRematch, forfeitGame, getGame, listGames, type GameDeps } from '../src/games';
import { createTestEnv, lastLogin, makeAccount, playFriendGame, playOut, seedQuestions, type TestEnv } from './helpers';

const DAY = 86_400_000;

let env: TestEnv;
let deps: GameDeps;

beforeEach(async () => {
  env = await createTestEnv();
  deps = env.services.games;
  await seedQuestions(deps.db);
});

const account = (nickname?: string, guest = false) => makeAccount(deps.db, { nickname, guest });

/** Gründet einen Club und nimmt die übrigen nacheinander auf. */
async function clubOf(founder: string, others: string[] = [], name = 'Familie'): Promise<string> {
  const { clubId } = await createClub(deps, founder, { name, language: 'de' });
  const { inviteCode } = await getClub(deps, clubId, founder);
  for (const id of others) {
    env.clock.advance(1000);
    await joinClub(deps, inviteCode, id);
  }
  return clubId;
}

const member = async (clubId: string, viewer: string, id = viewer) => (await getClub(deps, clubId, viewer)).members.find((m) => m.id === id)!;

const code = (expected: string) => expect.objectContaining({ code: expected });

describe('Club gründen', () => {
  it('legt den Club mit dem Gründer als erstem Mitglied an', async () => {
    const a = await account('Lena');
    const clubId = await clubOf(a);
    const club = await getClub(deps, clubId, a);
    expect(club).toMatchObject({ name: 'Familie', language: 'de', isFounder: true, lastWeek: null });
    expect(club.members).toEqual([expect.objectContaining({ id: a, isMe: true, isFounder: true, canChallenge: false, weekRank: null })]);
    expect(await listClubs(deps, a)).toEqual([
      { id: clubId, name: 'Familie', language: 'de', memberCount: 1, weekRank: null, weekPoints: 0 },
    ]);
  });

  it('verlangt ein gesichertes Konto, einen gültigen Namen und eine bekannte Sprache', async () => {
    const guest = await account(undefined, true);
    const a = await account();
    await expect(createClub(deps, guest, { name: 'Familie', language: 'de' })).rejects.toEqual(code('forbidden'));
    await expect(createClub(deps, a, { name: 'ab', language: 'de' })).rejects.toEqual(code('invalid_club_name'));
    await expect(createClub(deps, a, { name: '1234', language: 'de' })).rejects.toEqual(code('invalid_club_name'));
    await expect(createClub(deps, a, { name: 'Familie', language: 'xx' })).rejects.toEqual(code('rule_violation'));
  });

  it('erlaubt denselben Namen mehrfach, aber je Spieler nur eine begrenzte Zahl an Clubs', async () => {
    const a = await account();
    for (let i = 0; i < CLUB.maxPerAccount; i++) await createClub(deps, a, { name: 'Familie', language: 'de' });
    await expect(createClub(deps, a, { name: 'Noch einer', language: 'de' })).rejects.toEqual(code('limit_reached'));

    const b = await account();
    const other = await clubOf(b);
    const { inviteCode } = await getClub(deps, other, b);
    await expect(joinClub(deps, inviteCode, a)).rejects.toEqual(code('limit_reached'));
  });
});

describe('Clublink', () => {
  it('zeigt ohne Konto Name, Sprache und Mitgliederzahl; Mitglieder bekommen den Club genannt', async () => {
    const a = await account();
    const clubId = await clubOf(a);
    const { inviteCode } = await getClub(deps, clubId, a);
    expect(await getClubInvite(deps, inviteCode, null)).toEqual({ name: 'Familie', language: 'de', memberCount: 1, full: false, clubId: null });
    expect(await getClubInvite(deps, inviteCode, a)).toMatchObject({ clubId });
    await expect(getClubInvite(deps, 'gibtsnicht', null)).rejects.toEqual(code('not_found'));
  });

  it('nimmt auch Gäste auf, zweimal beitreten ändert nichts', async () => {
    const a = await account();
    const guest = await account(undefined, true);
    const clubId = await clubOf(a, [guest]);
    const { inviteCode } = await getClub(deps, clubId, a);
    expect(await joinClub(deps, inviteCode, guest)).toEqual({ clubId });
    expect((await getClub(deps, clubId, guest)).members).toHaveLength(2);
  });

  it('nimmt in einen vollen Club niemanden mehr auf', async () => {
    const founder = await account();
    const others: string[] = [];
    for (let i = 1; i < CLUB.maxMembers; i++) others.push(await account());
    const clubId = await clubOf(founder, others);
    const { inviteCode } = await getClub(deps, clubId, founder);
    expect(await getClubInvite(deps, inviteCode, null)).toMatchObject({ full: true, memberCount: CLUB.maxMembers });
    await expect(joinClub(deps, inviteCode, await account())).rejects.toEqual(code('limit_reached'));
  });

  it('gilt nach dem Erneuern nicht mehr', async () => {
    const a = await account();
    const clubId = await clubOf(a);
    const before = (await getClub(deps, clubId, a)).inviteCode;
    await renewClubLink(deps, clubId, a);
    expect((await getClub(deps, clubId, a)).inviteCode).not.toBe(before);
    await expect(joinClub(deps, before, await account())).rejects.toEqual(code('not_found'));
  });
});

describe('Verwalten und verlassen', () => {
  it('zeigt Fremden nichts und lässt nur den Gründer verwalten', async () => {
    const a = await account();
    const b = await account();
    const stranger = await account();
    const clubId = await clubOf(a, [b]);
    await expect(getClub(deps, clubId, stranger)).rejects.toEqual(code('not_found'));
    await expect(removeClubMember(deps, clubId, stranger, stranger)).rejects.toEqual(code('not_found'));
    await expect(challengeClubMember(deps, clubId, stranger, a)).rejects.toEqual(code('not_found'));
    await expect(challengeClubMember(deps, clubId, a, stranger)).rejects.toEqual(code('not_found'));
    await expect(renameClub(deps, clubId, b, 'Anders')).rejects.toEqual(code('forbidden'));
    await expect(renewClubLink(deps, clubId, b)).rejects.toEqual(code('forbidden'));
    await expect(dissolveClub(deps, clubId, b)).rejects.toEqual(code('forbidden'));
    await expect(removeClubMember(deps, clubId, b, a)).rejects.toEqual(code('forbidden'));
    await renameClub(deps, clubId, a, 'Sippe');
    expect((await getClub(deps, clubId, b)).name).toBe('Sippe');
  });

  it('erneuert beim Entfernen den Link; wer wiederkommt, hat seine Punkte noch', async () => {
    const a = await account();
    const b = await account();
    const clubId = await clubOf(a, [b]);
    await playFriendGame(deps, b, a, [true, false]);
    const before = (await getClub(deps, clubId, a)).inviteCode;

    await removeClubMember(deps, clubId, a, b);
    const club = await getClub(deps, clubId, a);
    expect(club.members).toHaveLength(1);
    expect(club.inviteCode).not.toBe(before);
    expect((await listClubs(deps, b))).toEqual([]);

    await joinClub(deps, club.inviteCode, b);
    expect((await member(clubId, b)).totalPoints).toBe(3);
  });

  it('gibt den Club beim Austritt des Gründers an das dienstälteste registrierte Mitglied weiter', async () => {
    const a = await account();
    const guest = await account(undefined, true);
    const b = await account();
    const clubId = await clubOf(a, [guest, b]);
    await removeClubMember(deps, clubId, a, a);
    expect(await member(clubId, b)).toMatchObject({ isFounder: true });

    await removeClubMember(deps, clubId, b, b);
    expect(await member(clubId, guest)).toMatchObject({ isFounder: true });

    await removeClubMember(deps, clubId, guest, guest);
    expect((await deps.db.query('SELECT 1 FROM clubs')).rows).toEqual([]);
  });

  it('gibt die Gründerrolle weiter, wenn das Konto gelöscht oder der inaktive Gast aufgeräumt wird', async () => {
    const a = await account();
    const b = await account(undefined, true);
    const clubId = await clubOf(a, [b]);
    await deleteAccount(env.services, a);
    expect(await member(clubId, b)).toMatchObject({ isFounder: true });

    env.clock.advance(1000 * DAY);
    expect(await cleanupInactiveGuests(env.deps)).toBeGreaterThan(0);
    expect((await deps.db.query('SELECT 1 FROM clubs')).rows).toEqual([]);
  });

  it('nimmt Mitgliedschaft und Punkte mit, wenn ein Gast in ein Konto übergeht', async () => {
    const a = await account();
    const b = await account();
    const { account: guest } = await createGuest(env.deps, { ip: '9.0.0.1' });
    const clubId = await clubOf(a, [guest.id]);
    await playFriendGame(deps, guest.id, a, [true, false]);
    const { rows } = await deps.db.query<{ email: string }>('SELECT email FROM accounts WHERE id = $1', [b]);

    await requestLogin(env.deps, { email: rows[0]!.email, ip: '9.0.0.1', guestAccountId: guest.id });
    await redeemLink(env.deps, { token: lastLogin(env.mailer).token, currentAccountId: guest.id });

    expect((await getClub(deps, clubId, a)).members.map((m) => m.id)).toEqual([a, b]);
    expect((await member(clubId, b)).totalPoints).toBe(3);
  });
});

describe('Ligapunkte', () => {
  it('zählt jede Partie zwischen Mitgliedern in jedem gemeinsamen Club, sonst nirgends', async () => {
    const a = await account();
    const b = await account();
    const c = await account();
    const family = await clubOf(a, [b]);
    const office = await clubOf(a, [b, c], 'Büro');
    const gameId = await playFriendGame(deps, a, b, [true, false]);

    for (const clubId of [family, office]) {
      expect((await member(clubId, a)).weekPoints).toBe(3);
      expect((await member(clubId, a, b)).weekPoints).toBe(0);
    }
    expect((await getGame(deps, gameId, a)).clubResults).toEqual([
      { clubId: family, name: 'Familie', points: 3 },
      { clubId: office, name: 'Büro', points: 3 },
    ]);
    expect((await getGame(deps, gameId, b)).clubResults.map((r) => r.points)).toEqual([0, 0]);

    await playFriendGame(deps, a, c, [true, false]);
    expect((await member(office, a)).weekPoints).toBe(6);
    expect((await member(family, a)).weekPoints).toBe(3);
  });

  it('zählt je Paar und Woche nur drei Partien', async () => {
    const a = await account();
    const b = await account();
    const clubId = await clubOf(a, [b]);
    for (let i = 0; i < CLUB.countedPerPairPerWeek; i++) await playFriendGame(deps, a, b, [true, false]);
    const over = await playFriendGame(deps, b, a, [true, false]);
    expect((await getGame(deps, over, b)).clubResults).toEqual([{ clubId, name: 'Familie', points: null }]);
    expect((await member(clubId, a)).weekPoints).toBe(9);
    expect((await member(clubId, a, b)).weekPoints).toBe(0);

    env.clock.advance(7 * DAY);
    await playFriendGame(deps, b, a, [true, false]);
    expect((await member(clubId, a, b)).weekPoints).toBe(3);
  });

  it('führt Woche und Gesamt getrennt, mit gleichem Platz bei Gleichstand und der Vorwoche', async () => {
    const a = await account('Anna');
    const b = await account('Ben');
    const c = await account('Cem');
    const clubId = await clubOf(a, [b, c]);
    await playFriendGame(deps, a, c, [true, false]);
    await playFriendGame(deps, b, c, [true, false]);

    let club = await getClub(deps, clubId, c);
    expect(club.members.map((m) => [m.nickname, m.weekRank, m.totalRank])).toEqual([
      ['Anna', 1, 1],
      ['Ben', 1, 1],
      ['Cem', null, null],
    ]);
    expect(await listClubs(deps, a)).toEqual([expect.objectContaining({ weekRank: 1, weekPoints: 3, memberCount: 3 })]);

    env.clock.advance(7 * DAY);
    await playFriendGame(deps, c, a, [true, true]);
    club = await getClub(deps, clubId, c);
    expect(club.members.map((m) => [m.nickname, m.weekPoints, m.totalPoints, m.weekRank])).toEqual([
      ['Anna', 1, 4, 1],
      ['Ben', 0, 3, null],
      ['Cem', 1, 1, 1],
    ]);
    expect(club.lastWeek).toMatchObject({ points: 3, winners: [{ nickname: 'Anna' }, { nickname: 'Ben' }] });
  });

  it('wertet eine Aufgabe als Sieg des Gegners', async () => {
    const a = await account();
    const b = await account();
    const clubId = await clubOf(a, [b]);
    const { gameId } = await challengeClubMember(deps, clubId, a, b);
    await forfeitGame(deps, gameId, a);
    expect((await member(clubId, a, b)).weekPoints).toBe(3);
    expect((await member(clubId, a)).weekPoints).toBe(0);
  });
});

describe('Herausforderung', () => {
  it('startet sofort eine Partie in der Clubsprache, der Herausforderer beginnt; eine laufende wird wiederverwendet', async () => {
    const a = await account();
    const b = await account();
    const clubId = await clubOf(a, [b]);
    const { gameId } = await challengeClubMember(deps, clubId, a, b);

    const mine = await getGame(deps, gameId, a);
    expect(mine).toMatchObject({ status: 'active', mode: 'friend', challenge: { clubName: 'Familie' }, canDeclineRematch: false });
    expect((await deps.db.query('SELECT language FROM games WHERE id = $1', [gameId])).rows).toEqual([{ language: 'de' }]);
    expect(mine.view!.mySlot).toBe(0);
    expect((await getGame(deps, gameId, b)).canDeclineRematch).toBe(true);
    expect((await listGames(deps, b))[0]).toMatchObject({ id: gameId, clubChallenge: true });
    expect((await member(clubId, a, b)).gameId).toBe(gameId);
    expect(await challengeClubMember(deps, clubId, b, a)).toEqual({ gameId });
  });

  it('kann der Herausgeforderte ablehnen, solange er nichts beantwortet hat; dann zählt nichts', async () => {
    const a = await account();
    const b = await account();
    const clubId = await clubOf(a, [b]);
    const { gameId } = await challengeClubMember(deps, clubId, a, b);
    await declineRematch(deps, gameId, b);
    expect((await getGame(deps, gameId, a)).status).toBe('cancelled');
    expect((await member(clubId, a)).weekPoints).toBe(0);
    expect((await member(clubId, a, b)).weekPoints).toBe(0);
  });

  it('kann nach der ersten Antwort nicht mehr abgelehnt werden', async () => {
    const a = await account();
    const b = await account();
    const clubId = await clubOf(a, [b]);
    const { gameId } = await challengeClubMember(deps, clubId, a, b);
    // Spielen, bis der Herausgeforderte geantwortet hat.
    for (let i = 0; i < 10; i++) {
      if (!(await getGame(deps, gameId, b)).canDeclineRematch) break;
      await playOut(deps, gameId, [a, b], [true, true], 1);
    }
    await expect(declineRematch(deps, gameId, b)).rejects.toEqual(code('invalid_state'));
  });

  it('bleibt nach dem Auflösen des Clubs eine ablehnbare Partie ohne Clubnamen', async () => {
    const a = await account();
    const b = await account();
    const clubId = await clubOf(a, [b]);
    const { gameId } = await challengeClubMember(deps, clubId, a, b);
    await dissolveClub(deps, clubId, a);
    expect(await getGame(deps, gameId, b)).toMatchObject({ challenge: { clubName: null }, canDeclineRematch: true });
  });

  it('gibt es nicht zwischen Spielern, die sich blockiert haben', async () => {
    const a = await account();
    const b = await account();
    const clubId = await clubOf(a, [b]);
    await blockAccount(deps, b, a);
    expect((await member(clubId, a, b)).canChallenge).toBe(false);
    await expect(challengeClubMember(deps, clubId, a, b)).rejects.toEqual(code('blocked'));
  });
});
