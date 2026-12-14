<script lang="ts">
  import { CLUB } from '@openquiz/core';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { api, clubInviteUrl, type ApiOutput } from '#lib/api.ts';
  import Avatar from '#lib/Avatar.svelte';
  import InviteShare from '#lib/InviteShare.svelte';
  import { session } from '#lib/session.svelte.ts';
  import { i18n, languageName, t } from '#lib/i18n.svelte.ts';

  type Club = ApiOutput<'GET', '/clubs/:id'>;
  type Member = Club['members'][number];

  const id = $derived(page.params.id ?? '');

  let club = $state<Club | null>(null);
  let error = $state('');
  let inviting = $state(false);
  let board = $state<'week' | 'total'>('week');
  let busy = $state<string | null>(null);

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : t('common.error'));

  async function load() {
    try {
      await session.ensure();
      club = await api('GET', '/clubs/:id', { params: { id } });
      error = '';
    } catch (e) {
      fail(e);
    }
  }

  onMount(() => {
    void load();
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  });

  const points = (m: Member) => (board === 'week' ? m.weekPoints : m.totalPoints);
  const rank = (m: Member) => (board === 'week' ? m.weekRank : m.totalRank);
  /** Die Mitglieder kommen in Beitrittsreihenfolge; bei Gleichstand bleibt sie erhalten. */
  const ranking = $derived(club ? [...club.members].sort((a, b) => points(b) - points(a)) : []);
  const winners = $derived(club?.lastWeek ? new Intl.ListFormat(i18n.lang).format(club.lastWeek.winners.map((w) => w.nickname)) : '');

  async function challenge(member: Member) {
    error = '';
    busy = member.id;
    try {
      const { gameId } = await api('POST', '/clubs/:id/members/:accountId/game', { params: { id, accountId: member.id } });
      await goto(`/game/${gameId}`);
    } catch (e) {
      fail(e);
    } finally {
      busy = null;
    }
  }

  async function leave() {
    if (!club || !session.account || !confirm(t('club.confirmLeave', { name: club.name }))) return;
    try {
      await api('DELETE', '/clubs/:id/members/:accountId', { params: { id, accountId: session.account.id } });
      await goto('/');
    } catch (e) {
      fail(e);
    }
  }
</script>

<div class="stack">
  {#if !club}
    {#if error}
      <div class="card stack">
        <p class="error">{error}</p>
        <a class="button secondary" href="/">{t('common.home')}</a>
      </div>
    {:else}
      <p class="muted">{t('common.loading')}</p>
    {/if}
  {:else}
    <div class="row between head">
      <div class="title">
        <h1>{club.name}</h1>
        <p class="muted">{languageName(club.language)} · {t('club.members', { n: club.members.length })}</p>
      </div>
      {#if club.members.length > 1}
        <button class="secondary" aria-expanded={inviting} onclick={() => (inviting = !inviting)}>{t('club.invite')}</button>
      {/if}
    </div>

    {#if inviting || club.members.length === 1}
      <div class="card stack">
        <h2>{t('club.inviteTitle')}</h2>
        <p class="muted last">{t('club.inviteText')}</p>
        <InviteShare link={clubInviteUrl(club.inviteCode)} text={t('club.shareText', { name: club.name })} />
      </div>
    {/if}

    {#if club.lastWeek}
      <div class="card row winner">
        <span class="trophy" aria-hidden="true">🏆</span>
        <span class="faces">
          {#each club.lastWeek.winners.slice(0, 3) as w (w.id)}<Avatar id={w.id} avatar={w.avatar} flame={w.flame} size={36} />{/each}
        </span>
        <span class="text">
          <span class="muted small">{t('club.lastWinner')}</span>
          <strong>{winners} · {t(club.lastWeek.winners.length > 1 ? 'club.pointsEach' : 'club.points', { n: club.lastWeek.points })}</strong>
        </span>
      </div>
    {/if}

    <div class="row" role="tablist">
      <button role="tab" aria-selected={board === 'week'} class:secondary={board !== 'week'} onclick={() => (board = 'week')}>{t('club.thisWeek')}</button>
      <button role="tab" aria-selected={board === 'total'} class:secondary={board !== 'total'} onclick={() => (board = 'total')}>{t('club.total')}</button>
    </div>
    <p class="muted small last">{t('club.scoring', { win: CLUB.points.win, draw: CLUB.points.draw, n: CLUB.countedPerPairPerWeek })}</p>

    {#if error}<p class="error">{error}</p>{/if}
    <ol>
      {#each ranking as m (m.id)}
        <li class="card" class:me={m.isMe}>
          <span class="pos muted">{rank(m) === null ? '–' : `${rank(m)}.`}</span>
          <Avatar id={m.id} avatar={m.avatar} flame={m.flame} size={36} />
          <span class="who">
            <strong>{m.isMe ? t('club.you') : m.nickname}</strong>
            <span class="muted small">{t('club.points', { n: points(m) })}</span>
          </span>
          {#if m.gameId}
            <a class="button secondary" href={`/game/${m.gameId}`}>{t('friends.toGame')}</a>
          {:else if m.canChallenge}
            <button disabled={busy !== null} onclick={() => challenge(m)}>{t('friends.play')}</button>
          {/if}
        </li>
      {/each}
    </ol>

    <div class="row manage">
      {#if club.isFounder}<a class="button secondary" href={`/club/${club.id}/manage`}>{t('club.manage')}</a>{/if}
      <button class="danger" onclick={leave}>{t('club.leave')}</button>
    </div>
  {/if}
</div>

<style>
  .head { gap: 0.75rem; }
  .title { min-width: 0; }
  h1 { margin: 0; overflow-wrap: anywhere; }
  h2 { margin: 0; }
  .title p, .last { margin: 0; }
  .small { font-size: 0.85rem; }
  .winner { gap: 0.6rem; padding: 0.65rem 0.75rem; }
  .trophy { font-size: 1.5rem; line-height: 1; }
  .faces { display: flex; gap: 0.25rem; line-height: 0; }
  .text { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
  ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  li { display: flex; align-items: center; gap: 0.6rem; min-height: 58px; padding: 0.4rem 0.75rem; }
  li.me { border-color: var(--primary); }
  li :global(.avatar) { flex: none; }
  .pos { min-width: 1.5rem; font-weight: 800; font-variant-numeric: tabular-nums; }
  .who { flex: 1; display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
  .who strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  li .button, li button { flex: none; padding: 0.5rem 0.75rem; }
  .manage > * { flex: 1; }
</style>
