<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { api, inviteUrl, type ApiOutput } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import Avatar from '#lib/Avatar.svelte';
  import ClubRows from '#lib/ClubRows.svelte';
  import InviteShare from '#lib/InviteShare.svelte';
  import { t } from '#lib/i18n.svelte.ts';

  type Friend = ApiOutput<'GET', '/friends'>['friends'][number];

  let link = $state('');
  let friends = $state<Friend[] | null>(null);
  /** `null`, solange nicht geladen: Dann erscheint weder die Liste noch „Club gründen“. */
  let clubs = $state<ApiOutput<'GET', '/clubs'>['clubs'] | null>(null);
  let busy = $state<string | null>(null);
  /** Aus dem Menü („Deine Clubs“): Dann steht auch „Club gründen“ ohne Club ganz oben. */
  const forClubs = $derived(page.url.hash === '#clubs');
  let error = $state('');

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : t('common.error'));

  onMount(async () => {
    try {
      await session.ensure();
      // Legt den persönlichen Link beim ersten Mal an; die Sprache der Fragen folgt der eigenen.
      void api('GET', '/clubs').then((res) => (clubs = res.clubs), () => {});
      const [invite, list] = await Promise.all([api('POST', '/invite-link'), api('GET', '/friends')]);
      link = inviteUrl(invite.inviteCode);
      friends = list.friends;
    } catch (e) {
      fail(e);
    }
  });

  /** Startet sofort eine Partie gegen den Freund (läuft schon eine, geht es dorthin). */
  async function play(friend: Friend) {
    if (friend.gameId) return goto(`/game/${friend.gameId}`);
    error = '';
    busy = friend.id;
    try {
      const { gameId } = await api('POST', '/friends/:accountId/game', { params: { accountId: friend.id } });
      await goto(`/game/${gameId}`);
    } catch (e) {
      fail(e);
    } finally {
      busy = null;
    }
  }

  /** „Bilanz 4 : 3 · du führst“ */
  function recordText({ nickname, record }: Friend) {
    const lead = record.won > record.lost ? t('h2h.youLead') : record.won < record.lost ? t('h2h.theyLead', { name: nickname }) : t('h2h.even');
    return `${t('h2h.short', { score: `${record.won}\u00a0:\u00a0${record.lost}` })} · ${lead}`;
  }

  async function remove(friend: Friend) {
    if (!confirm(t('friends.confirmRemove', { name: friend.nickname }))) return;
    try {
      await api('DELETE', '/friends/:accountId', { params: { accountId: friend.id } });
      friends = (friends ?? []).filter((f) => f.id !== friend.id);
    } catch (e) {
      fail(e);
    }
  }
</script>

<div class="stack">
  {#if clubs?.length}
    <div class="card stack">
      <div class="row between">
        <h1>{t('club.yours')}</h1>
        <span class="muted record">{t('club.thisWeekShort')}</span>
      </div>
      <ClubRows {clubs} language />
      <a class="button secondary" href="/club/new">{t('club.create')}</a>
    </div>
  {/if}

  {#if forClubs}{@render found()}{/if}

  {#if friends?.length}
    <div class="card stack">
      <h1>{t('friends.title')}</h1>
      <ul class="friends">
        {#each friends as f (f.id)}
          <li class="row between">
            <span class="row who">
              <Avatar id={f.id} avatar={f.avatar} flame={f.flame} size={40} />
              <span class="text">
                <strong class="name">{f.nickname}</strong>
                {#if f.record.won + f.record.drawn + f.record.lost}<span class="muted record">{recordText(f)}</span>{/if}
              </span>
            </span>
            <div class="row">
              <button class:secondary={!!f.gameId} disabled={busy !== null} onclick={() => play(f)}>
                {f.gameId ? t('friends.toGame') : t('friends.play')}
              </button>
              <button class="secondary icon" onclick={() => remove(f)} aria-label={t('friends.remove', { name: f.nickname })} title={t('friends.remove', { name: f.nickname })}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  <div class="card stack">
    <h1>{t('game.shareInvite')}</h1>
    <p class="muted">{t('invite.text')}</p>
    {#if link}
      <InviteShare {link} />
    {:else if !error}
      <p class="muted">{t('common.loading')}</p>
    {/if}
    {#if friends && !friends.length}<p class="muted">{t('friends.empty')}</p>{/if}
    {#if error}<p class="error">{error}</p>{/if}
  </div>

  <!-- Ohne Club unter dem persönlichen Link, damit das Teilen nicht nach unten rutscht. -->
  {#if !forClubs}{@render found()}{/if}
  <a class="button secondary" href="/">{t('common.home')}</a>
</div>

{#snippet found()}
  {#if clubs && !clubs.length}
    <div class="card stack">
      <h2>{t('club.create')}</h2>
      <p class="muted">{t('club.pitch')}</p>
      <a class="button secondary" href="/club/new">{t('club.create')}</a>
    </div>
  {/if}
{/snippet}

<style>
  h2 { margin: 0; }
  .friends { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .friends li { gap: 0.75rem; }
  .who { min-width: 0; gap: 0.6rem; }
  .text { display: flex; flex-direction: column; min-width: 0; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .record { font-size: 0.8rem; }
  .icon { display: grid; place-items: center; padding: 0 0.7rem; align-self: stretch; }
  svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
</style>
