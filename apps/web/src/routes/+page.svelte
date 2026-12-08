<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { ApiError, api, APP_MODE, DEFAULT_APP_SERVER, serverUrl, setServerUrl, type GameSummary } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import NotifyButton from '#lib/NotifyButton.svelte';
  import NotifyPrompt from '#lib/NotifyPrompt.svelte';
  import { watchTurns } from '#lib/notifications.svelte.ts';
  import RankCard from '#lib/RankCard.svelte';
  import Avatar from '#lib/Avatar.svelte';
  import { i18n, languageName, t } from '#lib/i18n.svelte.ts';

  let games = $state<GameSummary[]>([]);
  let loading = $state(true);
  let error = $state('');
  let searching = $state(false);
  let serverInput = $state(serverUrl());
  let poll: ReturnType<typeof setInterval> | undefined;

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : t('common.error'));

  async function load() {
    try {
      games = (await api('GET', '/games')).games;
      watchTurns(
        games.filter((g) => g.status === 'active').map((g) => ({ id: g.id, myTurn: g.myTurn, opponent: g.opponent?.nickname ?? null })),
        true,
      );
    } catch (e) {
      fail(e);
    }
  }

  onMount(() => {
    (async () => {
      try {
        await session.ensure();
        await load();
        // War eine Suche offen (z. B. Seite neu geladen)?
        const m = await api('GET', '/matchmaking');
        if (m.matched) await goto(`/game/${m.gameId}`);
        else if (m.waiting) startSearchPolling();
      } catch (e) {
        fail(e);
      } finally {
        loading = false;
      }
    })();
    const refresh = setInterval(load, 15000);
    return () => {
      clearInterval(refresh);
      clearInterval(poll);
    };
  });

  function startSearchPolling() {
    searching = true;
    clearInterval(poll);
    poll = setInterval(async () => {
      try {
        const m = await api('GET', '/matchmaking');
        if (m.matched) {
          clearInterval(poll);
          await goto(`/game/${m.gameId}`);
        } else if (!m.waiting) {
          searching = false;
          clearInterval(poll);
        }
      } catch (e) {
        fail(e);
      }
    }, 3000);
  }

  async function findRandom() {
    error = '';
    try {
      const m = await api('POST', '/matchmaking');
      if (m.matched) await goto(`/game/${m.gameId}`);
      else startSearchPolling();
    } catch (e) {
      fail(e);
    }
  }

  async function cancelSearch() {
    clearInterval(poll);
    searching = false;
    await api('DELETE', '/matchmaking').catch(fail);
  }

  function saveServer() {
    setServerUrl(serverInput);
    location.reload();
  }

  const myTurn = $derived(games.filter((g) => g.status === 'active' && g.myTurn));
  const waitingForOpponent = $derived(games.filter((g) => g.status === 'active' && !g.myTurn));
  const invites = $derived(games.filter((g) => g.status === 'waiting'));
  const finished = $derived(games.filter((g) => g.status === 'finished' || g.status === 'forfeited'));

  function resultLabel(g: GameSummary) {
    if (g.winner === 'draw') return t('home.draw');
    return g.winner === g.mySlot ? t('home.won') : t('home.lost');
  }
</script>

{#if loading}
  <p class="muted">{t('common.loading')}</p>
{:else if !session.account}
  <div class="card stack">
    <h2>{t('home.noConnection')}</h2>
    <p class="error">{error || session.error}</p>
    {#if APP_MODE}
      <label for="server">{t('home.serverAddress')}</label>
      <input id="server" bind:value={serverInput} placeholder={DEFAULT_APP_SERVER} />
      <button onclick={saveServer}>{t('common.save')}</button>
    {/if}
  </div>
{:else}
  <div class="stack">
    <div class="card stack">
      <div class="row wrap">
        <a class="button" href="/invite">{t('home.playFriend')}</a>
        {#if searching}
          <button class="secondary" onclick={cancelSearch}>{t('home.cancelSearch')}</button>
        {:else}
          <button class="secondary" onclick={findRandom}>{t('common.randomOpponent')}</button>
        {/if}
      </div>
      {#if searching}<p class="muted">{t('home.searching', { language: languageName(i18n.lang) })}</p>{/if}
      {#if error}<p class="error">{error}</p>{/if}
    </div>

    {#if session.account.isGuest && session.account.gamesPlayed >= 1}
      <div class="card stack">
        <h2>{t('home.secureTitle')}</h2>
        <p class="muted">{t('home.secureText')}</p>
        <a class="button secondary" href="/login">{t('home.secureButton')}</a>
      </div>
    {/if}

    {#if waitingForOpponent.length || invites.length}<NotifyPrompt />{/if}

    {#if myTurn.length}
      <section class="stack">
        <h2>{t('home.yourTurn')}</h2>
        {#each myTurn as g (g.id)}
          {@render gameCard(g)}
        {/each}
      </section>
    {/if}
    {#if waitingForOpponent.length}
      <section class="stack">
        <h2>{t('home.waitingForOpponent')}</h2>
        {#each waitingForOpponent as g (g.id)}
          {@render gameCard(g)}
        {/each}
      </section>
    {/if}
    {#if invites.length}
      <section class="stack">
        <h2>{t('home.openInvites')}</h2>
        {#each invites as g (g.id)}
          {@render gameCard(g)}
        {/each}
      </section>
    {/if}
    {#if finished.length}
      <section class="stack">
        <h2>{t('home.finished')}</h2>
        {#each finished.slice(0, 10) as g (g.id)}
          {@render gameCard(g)}
        {/each}
      </section>
    {/if}
    {#if !games.length}
      <p class="muted">{t('home.noGames')}</p>
    {/if}

    <RankCard />


    <div class="card stack">
      <div class="row profile-head">
        <a class="avatar-link" href="/avatar" aria-label={t('menu.changeAvatar')} title={t('menu.changeAvatar')}>
          <Avatar id={session.account.id} avatar={session.account.avatar} size={56} />
        </a>
        <div>
          <h2>{t('home.profile')}</h2>
          <a class="small" href="/avatar">{t('menu.changeAvatar')}</a>
        </div>
      </div>
      <div class="row between">
        <strong>{t('home.level', { n: session.account.level.level })}</strong>
        <span class="muted">{session.account.level.into}/{session.account.level.span} XP</span>
      </div>
      <div class="bar" role="progressbar" aria-label={t('home.levelProgress')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(session.account.level.fraction * 100)}>
        <div class="fill" style="width: {session.account.level.fraction * 100}%"></div>
      </div>
      <p class="muted">
        {t(`role.${session.role}` as const)} · Elo {session.account.elo} · {t('common.games', { n: session.account.gamesPlayed })}
        {#if session.account.streakDays > 0}· {t('home.streak', { n: session.account.streakDays })}{session.account.playedToday ? '' : t('home.streakKeep')}{/if}
      </p>
      {#if session.account.isGuest}
        <a class="button" href="/login">{t('menu.login')}</a>
      {/if}
      {#if !APP_MODE}<div class="row wrap"><NotifyButton /></div>{/if}
      {#if APP_MODE}
        <label for="server2">Server</label>
        <div class="row"><input id="server2" bind:value={serverInput} /><button class="secondary" onclick={saveServer}>{t('home.change')}</button></div>
      {/if}
    </div>

    <a class="button secondary" href="/contribute">{t('home.contribute')}</a>
  </div>
{/if}

{#snippet gameCard(g: GameSummary)}
  <a class="card row between game" href={`/game/${g.id}`}>
    <div class="row who">
      <Avatar id={g.opponent?.id ?? null} avatar={g.opponent?.avatar ?? null} size={44} />
      <div class="who-text">
      <strong>{g.opponent?.nickname ?? (g.status === 'waiting' ? t('home.waitingForPlayer') : t('common.deletedPlayer'))}</strong>
      <div class="muted">
        {#if g.status === 'finished' || g.status === 'forfeited'}{resultLabel(g)}{:else if g.status === 'waiting'}{t('home.inviteOpen')}{:else}{g.mode === 'random' ? t('common.randomOpponent') : t('home.friend')}{/if}
      </div>
      </div>
    </div>
    <div class="row">
      {#if g.scores}<span class="score">{g.scores[g.mySlot]} : {g.scores[g.mySlot === 0 ? 1 : 0]}</span>{/if}
      {#if g.myTurn && g.status === 'active'}<span class="badge turn">{t('home.turnBadge')}</span>{/if}
    </div>
  </a>
{/snippet}

<style>
  .bar { height: 8px; border-radius: 99px; background: var(--border); overflow: hidden; }
  .fill { height: 100%; background: var(--primary); }
  .game { text-decoration: none; color: var(--text); }
  .who { gap: 0.75rem; min-width: 0; }
  .who-text { min-width: 0; }
  .profile-head { gap: 0.75rem; }
  .profile-head h2 { margin: 0; }
  .avatar-link { line-height: 0; border-radius: 50%; }
  .small { font-size: 0.85rem; }
  .score { font-weight: 800; font-variant-numeric: tabular-nums; }
</style>
