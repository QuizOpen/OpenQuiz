import { CLUB } from '@openquiz/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { blockAccount, createGuest, deleteAccount, redeemLink, requestLogin, unblockAccount } from '../src';
import {
  acceptClubInvitation, createClub, declineClubInvitation, dissolveClub, getClub, inviteToClub, joinClub, listClubInvitations,
  listInvitableClubs, removeClubMember,
} from '../src/clubs';
import { addFriend, type GameDeps } from '../src/games';
import { addSubscription, createNotifier, listNotifications, waitForNotifications, type PushPayload, type Subscription } from '../src/push';
import { createTestEnv, lastLogin, makeAccount, playFriendGame, seedQuestions, type TestEnv } from './helpers';

let env: TestEnv;
let deps: GameDeps;
/** Lena hat den Club „Familie“ gegründet und Ben als Freund gespeichert. */
let lena: string;
let ben: string;
let clubId: string;

beforeEach(async () => {
  env = await createTestEnv();
  deps = env.services.games;
  await seedQuestions(deps.db);
  lena = await makeAccount(deps.db, { nickname: 'Lena' });
  ben = await friendOf(lena, 'Ben');
  clubId = (await createClub(deps, lena, { name: 'Familie', language: 'de' })).clubId;
});

async function friendOf(owner: string, nickname?: string): Promise<string> {
  const id = await makeAccount(deps.db, { nickname });
  await befriend(owner, id);
  return id;
}

async function befriend(owner: string, id: string): Promise<void> {
  await playFriendGame(deps, owner, id, [true, false]);
  await addFriend(deps, owner, id);
}

async function join(id: string, club = clubId, member = lena): Promise<void> {
  env.clock.advance(1000);
  await joinClub(deps, (await getClub(deps, club, member)).inviteCode, id);
}

const state = async (friend = ben, viewer = lena) => (await listInvitableClubs(deps, viewer, friend)).find((c) => c.id === clubId)?.state;

async function invitationFor(id = ben): Promise<string> {
  const [first] = await listClubInvitations(deps, id);
  return first!.id;
}

const code = (expected: string) => expect.objectContaining({ code: expected });

describe('Einladen', () => {
  it('zeigt dem Freund Club und Einladenden, ohne ihn aufzunehmen', async () => {
    await inviteToClub(deps, clubId, lena, ben);
    expect(await listClubInvitations(deps, ben)).toEqual([
      {
        id: expect.any(String),
        club: { name: 'Familie', language: 'de', memberCount: 1, full: false },
        inviter: expect.objectContaining({ id: lena, nickname: 'Lena' }),
      },
    ]);
    expect((await getClub(deps, clubId, lena)).members).toHaveLength(1);
    expect(await listClubInvitations(deps, lena)).toEqual([]);
  });

  it('darf jedes Mitglied, auch ohne den Club zu verwalten', async () => {
    const cem = await friendOf(lena, 'Cem');
    const dana = await friendOf(cem, 'Dana');
    await join(cem);
    await inviteToClub(deps, clubId, cem, dana);
    expect((await listClubInvitations(deps, dana))[0]!.inviter.nickname).toBe('Cem');
  });

  it('geht nur als Mitglied und nur an jemanden aus der eigenen Freundesliste', async () => {
    const stranger = await makeAccount(deps.db);
    await expect(inviteToClub(deps, clubId, lena, stranger)).rejects.toEqual(code('not_found'));
    await expect(inviteToClub(deps, clubId, lena, lena)).rejects.toEqual(code('not_found'));

    const outsider = await makeAccount(deps.db);
    await befriend(outsider, ben);
    await expect(inviteToClub(deps, clubId, outsider, ben)).rejects.toEqual(code('not_found'));
  });

  it('geht nicht, wenn der Freund schon dabei oder der Club voll ist', async () => {
    const cem = await friendOf(lena);
    await join(ben);
    await expect(inviteToClub(deps, clubId, lena, ben)).rejects.toEqual(code('invalid_state'));

    for (let i = 2; i < CLUB.maxMembers; i++) await join(await makeAccount(deps.db));
    await expect(inviteToClub(deps, clubId, lena, cem)).rejects.toEqual(code('limit_reached'));
  });

  it('bleibt beim zweiten Mal eine Einladung, auch von einem anderen Mitglied', async () => {
    const cem = await friendOf(lena, 'Cem');
    await befriend(cem, ben);
    await join(cem);
    await inviteToClub(deps, clubId, lena, ben);
    await inviteToClub(deps, clubId, lena, ben);
    await inviteToClub(deps, clubId, cem, ben);
    expect((await listClubInvitations(deps, ben)).map((i) => i.inviter.nickname)).toEqual(['Lena']);
  });

  it('listet mehrere Einladungen in der Reihenfolge, in der sie kamen', async () => {
    const office = (await createClub(deps, lena, { name: 'Büro', language: 'de' })).clubId;
    await inviteToClub(deps, office, lena, ben);
    env.clock.advance(1000);
    await inviteToClub(deps, clubId, lena, ben);
    expect((await listClubInvitations(deps, ben)).map((i) => i.club.name)).toEqual(['Büro', 'Familie']);
  });
});

describe('Clubs zu einem Freund', () => {
  it('nennt je Club, ob er eingeladen werden kann, es schon ist, dabei ist oder der Club voll ist', async () => {
    expect(await state()).toBe('invitable');
    await inviteToClub(deps, clubId, lena, ben);
    expect(await state()).toBe('invited');
    await acceptClubInvitation(deps, await invitationFor(), ben);
    expect(await state()).toBe('member');

    const cem = await friendOf(lena);
    for (let i = 2; i < CLUB.maxMembers; i++) await join(await makeAccount(deps.db));
    expect(await state(cem)).toBe('full');
  });

  it('zeigt nur die eigenen Clubs, in Beitrittsreihenfolge', async () => {
    env.clock.advance(1000);
    await createClub(deps, lena, { name: 'Büro', language: 'en' });
    await createClub(deps, ben, { name: 'Bens Runde', language: 'de' });
    expect((await listInvitableClubs(deps, lena, ben)).map((c) => c.name)).toEqual(['Familie', 'Büro']);
  });

  it('gibt es nur zu Spielern aus der eigenen Freundesliste', async () => {
    await expect(listInvitableClubs(deps, lena, await makeAccount(deps.db))).rejects.toEqual(code('not_found'));
  });
});

describe('Annehmen', () => {
  beforeEach(() => inviteToClub(deps, clubId, lena, ben));

  it('macht den Eingeladenen zum Mitglied und erledigt die Einladung', async () => {
    const id = await invitationFor();
    expect(await acceptClubInvitation(deps, id, ben)).toEqual({ clubId });
    expect((await getClub(deps, clubId, ben)).members.map((m) => m.id)).toContain(ben);
    expect(await listClubInvitations(deps, ben)).toEqual([]);
  });

  it('darf nur der Eingeladene', async () => {
    const id = await invitationFor();
    await expect(acceptClubInvitation(deps, id, lena)).rejects.toEqual(code('not_found'));
    await expect(acceptClubInvitation(deps, id, await makeAccount(deps.db))).rejects.toEqual(code('not_found'));
  });

  it('scheitert an einem vollen Club; die Einladung bleibt für später', async () => {
    const id = await invitationFor();
    for (let i = 1; i < CLUB.maxMembers; i++) await join(await makeAccount(deps.db));
    expect((await listClubInvitations(deps, ben))[0]!.club.full).toBe(true);
    await expect(acceptClubInvitation(deps, id, ben)).rejects.toEqual(code('limit_reached'));
    expect(await listClubInvitations(deps, ben)).toHaveLength(1);
  });

  it('scheitert an der Grenze an Clubs je Spieler', async () => {
    for (let i = 0; i < CLUB.maxPerAccount; i++) await createClub(deps, ben, { name: 'Meiner', language: 'de' });
    await expect(acceptClubInvitation(deps, await invitationFor(), ben)).rejects.toEqual(code('limit_reached'));
  });

  it('erübrigt sich, wenn der Eingeladene über den Clublink kommt', async () => {
    const id = await invitationFor();
    await join(ben);
    expect(await listClubInvitations(deps, ben)).toEqual([]);
    await expect(acceptClubInvitation(deps, id, ben)).rejects.toEqual(code('not_found'));
  });

  it('wird nach dem Entfernen aus dem Club wieder möglich', async () => {
    await acceptClubInvitation(deps, await invitationFor(), ben);
    await removeClubMember(deps, clubId, lena, ben);
    expect(await state()).toBe('invitable');
  });
});

describe('Ablehnen', () => {
  beforeEach(() => inviteToClub(deps, clubId, lena, ben));

  it('nimmt die Einladung aus der Liste; für den Einladenden sieht sie weiter offen aus', async () => {
    await declineClubInvitation(deps, await invitationFor(), ben);
    expect(await listClubInvitations(deps, ben)).toEqual([]);
    expect(await state()).toBe('invited');
    await inviteToClub(deps, clubId, lena, ben);
    expect(await listClubInvitations(deps, ben)).toEqual([]);
  });

  it('darf nur der Eingeladene, und danach lässt sie sich nicht mehr annehmen', async () => {
    const id = await invitationFor();
    await expect(declineClubInvitation(deps, id, lena)).rejects.toEqual(code('not_found'));
    await declineClubInvitation(deps, id, ben);
    await expect(acceptClubInvitation(deps, id, ben)).rejects.toEqual(code('not_found'));
  });

  it('gilt auch, wenn der Einladende den Club verlässt und wiederkommt', async () => {
    const cem = await friendOf(lena);
    await join(cem);
    await declineClubInvitation(deps, await invitationFor(), ben);
    await removeClubMember(deps, clubId, lena, lena);
    await join(lena, clubId, cem);
    expect(await state()).toBe('invited');
  });
});

describe('Verfall', () => {
  let cem: string;
  let id: string;

  beforeEach(async () => {
    cem = await friendOf(lena, 'Cem');
    await join(cem);
    await inviteToClub(deps, clubId, lena, ben);
    id = await invitationFor();
  });

  it('wenn der Einladende austritt, auch über seinen Wiedereintritt hinaus', async () => {
    await removeClubMember(deps, clubId, lena, lena);
    expect(await listClubInvitations(deps, ben)).toEqual([]);
    await join(lena, clubId, cem);
    expect(await listClubInvitations(deps, ben)).toEqual([]);
    expect(await state()).toBe('invitable');
    await expect(acceptClubInvitation(deps, id, ben)).rejects.toEqual(code('not_found'));
  });

  it('wenn der Einladende sein Konto löscht', async () => {
    await deleteAccount(env.services, lena);
    expect(await listClubInvitations(deps, ben)).toEqual([]);
  });

  it('wenn der Club aufgelöst wird', async () => {
    await dissolveClub(deps, clubId, lena);
    expect(await listClubInvitations(deps, ben)).toEqual([]);
  });

  it.each([
    ['der Eingeladene den Einladenden', () => [ben, lena] as const],
    ['der Einladende den Eingeladenen', () => [lena, ben] as const],
  ])('wenn %s blockiert, auch über das Aufheben hinaus', async (_, pair) => {
    const [blocker, blocked] = pair();
    await blockAccount(deps, blocker, blocked);
    expect(await listClubInvitations(deps, ben)).toEqual([]);
    await expect(acceptClubInvitation(deps, id, ben)).rejects.toEqual(code('not_found'));
    await unblockAccount(deps, blocker, blocked);
    expect(await listClubInvitations(deps, ben)).toEqual([]);
  });
});

describe('Gast wird Konto', () => {
  async function loginAs(guestId: string, targetId: string): Promise<void> {
    const { rows } = await deps.db.query<{ email: string }>('SELECT email FROM accounts WHERE id = $1', [targetId]);
    await requestLogin(env.deps, { email: rows[0]!.email, ip: '9.0.0.1', guestAccountId: guestId });
    await redeemLink(env.deps, { token: lastLogin(env.mailer).token, currentAccountId: guestId });
  }

  let guest: string;

  beforeEach(async () => {
    guest = (await createGuest(env.deps, { ip: '9.0.0.1' })).account.id;
    await befriend(lena, guest);
    await inviteToClub(deps, clubId, lena, guest);
  });

  it('nimmt erhaltene Einladungen mit', async () => {
    await loginAs(guest, ben);
    expect((await listClubInvitations(deps, ben)).map((i) => i.club.name)).toEqual(['Familie']);
  });

  it('behält eine Ablehnung, auch wenn das Konto selbst noch eingeladen war', async () => {
    await inviteToClub(deps, clubId, lena, ben);
    await declineClubInvitation(deps, await invitationFor(guest), guest);
    await loginAs(guest, ben);
    expect(await listClubInvitations(deps, ben)).toEqual([]);
  });

  it('lässt Einladungen fallen in Clubs, in denen das Konto schon ist', async () => {
    await join(ben);
    await loginAs(guest, ben);
    expect((await deps.db.query('SELECT 1 FROM club_invitations')).rows).toEqual([]);
  });

  it('nimmt versandte Einladungen mit, außer denen an das Konto selbst', async () => {
    await join(guest);
    const dana = await friendOf(guest, 'Dana');
    await befriend(guest, ben);
    await inviteToClub(deps, clubId, guest, dana);
    await inviteToClub(deps, clubId, guest, ben);
    await loginAs(guest, ben);
    expect((await listClubInvitations(deps, dana)).map((i) => i.inviter.id)).toEqual([ben]);
    expect(await listClubInvitations(deps, ben)).toEqual([]);
  });
});

describe('Benachrichtigung', () => {
  const DAY = 86_400_000;
  let sent: { endpoint: string; payload: PushPayload }[];
  let notifying: GameDeps;
  let settled: () => Promise<void>;

  beforeEach(() => {
    sent = [];
    const send = async (sub: Subscription, payload: PushPayload) => {
      sent.push({ endpoint: sub.endpoint, payload });
      return 'ok' as const;
    };
    const notifier = createNotifier({ db: deps.db, now: deps.now, senders: { webpush: send, fcm: send, unifiedpush: send } });
    notifying = { ...deps, notifier };
    settled = () => notifier.settled();
  });

  const subscribe = (channel: 'webpush' | 'fcm' | 'unifiedpush', endpoint: string, version?: number) =>
    addSubscription(deps.db, ben, { channel, endpoint, version, keys: { p256dh: 'p', auth: 'a' } }, env.clock.now);

  async function invite(club = clubId): Promise<void> {
    await inviteToClub(notifying, club, lena, ben);
    await settled();
  }

  const inbox = async (version = 2) => (await listNotifications(deps.db, ben, 0, { version })).items;

  it('nennt dem Eingeladenen den Einladenden und den Club und führt zur Startseite', async () => {
    await subscribe('webpush', 'https://push.example/ben');
    await invite();
    expect(sent.map((s) => s.payload)).toEqual([
      { kind: 'club_invitation', gameId: null, name: 'Lena', url: '/', title: 'Einladung in einen Club', body: 'Lena lädt dich in „Familie“ ein.' },
    ]);
    expect(await inbox()).toEqual([expect.objectContaining({ kind: 'club_invitation', gameId: null, name: 'Lena' })]);
  });

  it('kommt in der Sprache des Clubs', async () => {
    const pub = (await createClub(deps, lena, { name: 'Pub team', language: 'en' })).clubId;
    await subscribe('webpush', 'https://push.example/ben');
    await invite(pub);
    expect(sent[0]!.payload).toMatchObject({ title: 'Club invitation', body: 'Lena invites you to “Pub team”.' });
  });

  it('kommt nicht noch einmal, wenn es die Einladung schon gibt', async () => {
    await invite();
    env.clock.advance(2 * DAY);
    await invite();
    expect(await inbox()).toHaveLength(1);
  });

  it('kommt von derselben Person höchstens einmal am Tag, auch aus verschiedenen Clubs', async () => {
    const office = (await createClub(deps, lena, { name: 'Büro', language: 'de' })).clubId;
    const pub = (await createClub(deps, lena, { name: 'Kneipe', language: 'de' })).clubId;
    await invite();
    env.clock.advance(DAY - 1000);
    await invite(office);
    expect(await inbox()).toHaveLength(1);
    expect(await listClubInvitations(deps, ben)).toHaveLength(2);
    env.clock.advance(2000);
    await invite(pub);
    expect(await inbox()).toHaveLength(2);
  });

  it('kommt von einer anderen Person auch am selben Tag', async () => {
    const cem = await friendOf(lena, 'Cem');
    await befriend(cem, ben);
    const other = (await createClub(deps, cem, { name: 'Cems Runde', language: 'de' })).clubId;
    await invite();
    await inviteToClub(notifying, other, cem, ben);
    await settled();
    expect(await inbox()).toHaveLength(2);
  });

  it('kommt nicht, wenn die Einladung scheitert', async () => {
    await join(ben);
    await expect(invite()).rejects.toEqual(code('invalid_state'));
    expect(await inbox()).toEqual([]);
  });

  it('lässt die Einladung gelten, wenn der Benachrichtigungsdienst ausfällt', async () => {
    const broken: GameDeps = { ...deps, notifier: { notify: async () => { throw new Error('kaputt'); } } };
    await inviteToClub(broken, clubId, lena, ben);
    expect(await listClubInvitations(deps, ben)).toHaveLength(1);
  });

  it('geht an ältere Apps nicht, die den Text selbst bauen; Web-Push bekommt sie immer', async () => {
    await subscribe('webpush', 'https://push.example/browser');
    await subscribe('fcm', 'alte-app');
    await subscribe('fcm', 'neue-app', 2);
    await subscribe('unifiedpush', 'https://push.example/alt');
    await invite();
    expect(sent.map((s) => s.endpoint).sort()).toEqual(['https://push.example/browser', 'neue-app']);
  });

  it('merkt sich die Version, wenn die App nach einem Update ihr Token erneut meldet', async () => {
    await subscribe('fcm', 'dieselbe-app');
    await subscribe('fcm', 'dieselbe-app', 2);
    await invite();
    expect(sent.map((s) => s.endpoint)).toEqual(['dieselbe-app']);
  });

  it('steht im Postfach nur für Apps, die sie kennen', async () => {
    await invite();
    expect(await inbox(1)).toEqual([]);
    expect(await inbox(2)).toHaveLength(1);
  });

  it('weckt das Long-Polling einer älteren App nicht', async () => {
    await invite();
    const started = Date.now();
    const res = await waitForNotifications(deps.db, ben, 0, { waitMs: 300, pollMs: 50, version: 1 });
    expect(res.items).toEqual([]);
    expect(Date.now() - started).toBeGreaterThanOrEqual(250);
    expect((await waitForNotifications(deps.db, ben, 0, { waitMs: 5000, version: 2 })).items).toHaveLength(1);
  });

  it.each([
    ['annimmt', async () => void (await acceptClubInvitation(deps, await invitationFor(), ben))],
    ['ablehnt', async () => declineClubInvitation(deps, await invitationFor(), ben)],
    ['über den Clublink kommt', async () => join(ben)],
  ])('verschwindet aus dem Postfach, wenn der Eingeladene %s', async (_, act) => {
    await invite();
    await act();
    expect(await inbox()).toEqual([]);
  });

  it('verschwindet aus dem Postfach, wenn der Club aufgelöst wird', async () => {
    await invite();
    await dissolveClub(deps, clubId, lena);
    expect(await inbox()).toEqual([]);
  });
});
