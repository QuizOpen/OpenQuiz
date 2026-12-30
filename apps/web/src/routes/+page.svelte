<script lang="ts">
  import { goto } from '$app/navigation';
  import { flameDays, GAME_CONFIG } from '@openquiz/core';
  import { onMount } from 'svelte';
  import { ApiError, api, APP_MODE, DEFAULT_APP_SERVER, serverUrl, setServerUrl, type GameSummary } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import NotifyButton from '#lib/NotifyButton.svelte';
  import NotifyPrompt from '#lib/NotifyPrompt.svelte';
  import PlayHint from '#lib/PlayHint.svelte';
  import { notifications, watchTurns } from '#lib/notifications.svelte.ts';
  import ClubsCard from '#lib/ClubsCard.svelte';
  import ClubInvitations from '#lib/ClubInvitations.svelte';
  import Avatar from '#lib/Avatar.svelte';
  import StandCard from '#lib/StandCard.svelte';
  import LevelMedal from '#lib/LevelMedal.svelte';
  import { i18n, languageName, rulesPath, t } from '#lib/i18n.svelte.ts';
  import { isBot } from '#lib/bot.ts';

  /** So viele Partien zeigen die gekürzten Listen zugeklappt. */
  const COLLAPSED = 3;
  /** So viele beendete zeigt die Liste aufgeklappt; die wartenden zeigt sie dann alle. */
  const FINISHED_EXPANDED = 10;

  let games = $state<GameSummary[]>([]);
  let allWaiting = $state(false);
  let allFinished = $state(false);
  let loading = $state(true);
  let error = $state('');
  /** Fehler beim Nachladen der Liste; verschwindet mit dem nächsten erfolgreichen Abruf. */
  let loadError = $state('');
  let networkFailures = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let searching = $state(false);
  let serverInput = $state(serverUrl());
  let poll: ReturnType<typeof setInterval> | undefined;
  /** Die Seite ist verlassen: Eine Anfrage, die erst jetzt zurückkommt, startet keine Abfrage mehr. */
  let left = false;

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : t('common.error'));

  /**
   * Holt die Partien. Kommt die Seite aus dem Hintergrund (Handy, installierte Web-App), ist das Netz oft
   * noch nicht wieder da und die erste Anfrage scheitert. Solange die Liste schon einmal geladen war, versucht
   * die Seite es dann kurz darauf still noch einmal und zeigt den Fehler erst, wenn er sich wiederholt.
   */
  async function load() {
    clearTimeout(retry);
    try {
      games = (await api('GET', '/games')).games;
      loadError = '';
      networkFailures = 0;
      watchTurns(
        games.filter((g) => g.status === 'active').map((g) => ({ id: g.id, myTurn: g.myTurn, opponent: g.opponent?.nickname ?? null })),
        true,
      );
    } catch (e) {
      if (isNetworkError(e) && !loading && ++networkFailures < 3) {
        retry = setTimeout(load, 2000 * networkFailures);
        return;
      }
      loadError = e instanceof Error ? e.message : t('common.error');
    }
  }

  const isNetworkError = (e: unknown) => e instanceof ApiError && e.code === 'network';

  const FIRST_START_KEY = 'oq_first_start_done';

  /**
   * Ist das der erste Start der App auf diesem Gerät? Merkt sich den Start, damit es nur einmal stimmt;
   * ohne Speicher gilt es nie, sonst würde bei jedem Besuch gesucht.
   */
  function consumeFirstStart(): boolean {
    try {
      if (localStorage.getItem(FIRST_START_KEY)) return false;
      localStorage.setItem(FIRST_START_KEY, '1');
      return true;
    } catch {
      return false;
    }
  }

  onMount(() => {
    (async () => {
      try {
        // XP und Serie ändern sich beim Spielen; ein schon geladenes Konto wäre sonst veraltet.
        if (session.account) void session.refresh().catch(() => {});
        await session.ensure();
        await load();
        // War eine Suche offen (z. B. Seite neu geladen)?
        const m = await api('GET', '/matchmaking');
        if (m.matched) await goto(`/game/${m.gameId}`);
        else if (m.waiting) startSearchPolling();
        // Erster Start ohne Partie: gleich einen Zufallsgegner suchen, damit man sofort losspielen kann.
        // Nicht für Bots: Sie bekämen einen echten Spieler zugeteilt und würden nie ziehen.
        else if (consumeFirstStart() && !games.length && !isBot(navigator.userAgent)) await findRandom();
      } catch (e) {
        fail(e);
      } finally {
        loading = false;
      }
    })();
    // Im Hintergrund nicht abfragen; beim Zurückkommen sofort.
    const refresh = setInterval(() => document.visibilityState === 'visible' && load(), 15000);
    const onVisible = () => document.visibilityState === 'visible' && !loading && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      left = true;
      clearInterval(refresh);
      clearInterval(poll);
      clearTimeout(retry);
      document.removeEventListener('visibilitychange', onVisible);
    };
  });

  function startSearchPolling() {
    if (left) return;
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
        // Ein Aussetzer des Netzes (etwa im Hintergrund) erledigt der nächste Abruf in drei Sekunden.
        if (!isNetworkError(e)) fail(e);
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
  const atGuestLimit = $derived(
    games.filter((g) => g.status === 'active' || g.status === 'waiting').length >= GAME_CONFIG.maxActiveGamesGuest,
  );
  /** Zu Ende, aber noch nicht angesehen: stehen oben, ohne Stand und Ausgang zu verraten. */
  const newResults = $derived(games.filter((g) => g.newResult));
  const finished = $derived(games.filter((g) => !g.newResult && (g.status === 'finished' || g.status === 'forfeited' || g.status === 'cancelled')));

  function resultLabel(g: GameSummary) {
    if (g.status === 'cancelled') return g.lapsed ? t('home.lapsed') : g.clubChallenge ? t('home.challengeDeclined') : t('home.cancelled');
    if (g.winner === 'draw') return t('home.draw');
    return g.winner === g.mySlot ? t('home.won') : t('home.lost');
  }
</script>

<!-- Wer noch keine Partie hat (auch Suchmaschinen), erfährt, worum es geht. -->
{#if !APP_MODE && !loading && !games.length}
  <section class="intro">
    <h1>{t('home.introTitle')}</h1>
    <p class="muted">{t('home.introText')}</p>
    <a href={rulesPath()} data-sveltekit-reload>{t('footer.rules')}</a>
  </section>
{/if}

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
    <div class="play">
      <a class="button" href="/invite">{t('home.playFriend')}</a>
      {#if searching}
        <button class="secondary" onclick={cancelSearch}>{t('home.cancelSearch')}</button>
      {:else}
        <button class="secondary" onclick={findRandom}>{t('common.randomOpponent')}</button>
      {/if}
    </div>
    {#if searching}
      <div class="card stack">
        <div class="search" aria-hidden="true">
          <span class="me"><Avatar id={session.account.id} avatar={session.account.avatar} flame={flameDays(session.account.streakDays)} size={56} /></span>
          <span class="vs">VS</span>
          <span class="unknown">?</span>
        </div>
        <p class="muted last">{t('home.searching', { language: languageName(i18n.lang) })}</p>
      </div>
    {/if}
    {#if error || loadError}<p class="error last">{error || loadError}</p>{/if}

    <PlayHint guest={session.account.isGuest && (session.account.gamesPlayed > 0 || games.length > 0)} />

    {#if session.account.isGuest && (session.account.gamesPlayed >= 1 || atGuestLimit)}
      <div class="card stack">
        <h2>{t('home.secureTitle')}</h2>
        <p class="muted">{t('home.secureText')}</p>
        <p class="muted">{t('home.guestLimit', { guest: GAME_CONFIG.maxActiveGamesGuest, registered: GAME_CONFIG.maxActiveGamesRegistered })}</p>
        <a class="button secondary" href="/login">{t('home.secureButton')}</a>
      </div>
    {/if}

    <!-- Erinnerung an Benachrichtigungen, solange sie aus sind: beim Warten auf den Gegner ausführlich, sonst als Knopf. -->
    {#if (waitingForOpponent.length || invites.length) && notifications.askable}
      <NotifyPrompt />
    {:else}
      <NotifyButton />
    {/if}

    {#if newResults.length || myTurn.length}
      <section class="card games">
        <h2 class="card-title">{t('home.yourTurn')}</h2>
        <ul>
          {#each [...newResults, ...myTurn] as g (g.id)}
            <li>{@render gameRow(g)}</li>
          {/each}
        </ul>
      </section>
    {/if}

    <ClubInvitations />

    <StandCard account={session.account} />
    <ClubsCard />

    {#if waitingForOpponent.length || invites.length}
      <section class="card games">
        <h2 class="card-title">{t('home.running')}</h2>
        {@render shortList(waitingForOpponent, waitingForOpponent.length, allWaiting, () => (allWaiting = !allWaiting), invites)}
      </section>
    {/if}
    {#if finished.length}
      <section class="card games">
        <h2 class="card-title">{t('home.finished')}</h2>
        {@render shortList(finished, FINISHED_EXPANDED, allFinished, () => (allFinished = !allFinished))}
      </section>
    {/if}
    {#if !games.length}
      <p class="muted">{t('home.noGames')}</p>
    {/if}

    <div class="links">
      <a class="button secondary contribute" href="/contribute">{t('home.contribute')}</a>
      <!-- Auch ohne eine Partie: Wer schon ein Konto hat (neues Gerät), meldet sich hier an. -->
      {#if session.account.isGuest}<a class="button secondary contribute" href="/login">{t('menu.login')}</a>{/if}
    </div>
  </div>
  <LevelMedal />
{/if}

{#snippet shortList(list: GameSummary[], max: number, expanded: boolean, toggle: () => void, always: GameSummary[] = [])}
  <ul>
    {#each [...list.slice(0, expanded ? max : COLLAPSED), ...always] as g (g.id)}
      <li>{@render gameRow(g)}</li>
    {/each}
  </ul>
  {#if list.length > COLLAPSED}
    <button class="secondary more" aria-expanded={expanded} onclick={toggle}>
      {expanded ? t('home.showLess') : t('home.showMore', { n: Math.min(list.length, max) - COLLAPSED })}
    </button>
  {/if}
{/snippet}

{#snippet gameRow(g: GameSummary)}
  {@const over = g.status === 'finished' || g.status === 'forfeited' || g.status === 'cancelled'}
  <a class="game" href={`/game/${g.id}`}>
    <Avatar id={g.opponent?.id ?? null} avatar={g.opponent?.avatar ?? null} flame={g.opponent?.flame ?? 0} size={36} />
    <span class="who">
      <strong>{g.opponent?.nickname ?? (g.status === 'waiting' ? t('home.openInvite') : t('common.deletedPlayer'))}</strong>
      <span class="muted sub">
        {#if g.newResult}{t('home.gameOver')}
        {:else if over}{resultLabel(g)}
        {:else if g.status === 'waiting'}{t('home.notAccepted')}
        {:else if g.mode === 'random'}{t('common.randomOpponent')}{#if !g.myTurn && g.opponent}&nbsp;· {t('home.waitingFor', { name: g.opponent.nickname })}{/if}
        {:else if !g.myTurn && g.opponent}{t('home.waitingForAlone', { name: g.opponent.nickname })}{/if}
        {#if g.rematched && !g.newResult}<span class="badge">{t('home.rematched')}</span>{/if}
      </span>
    </span>
    {#if g.newResult}<span class="badge turn">{t('home.seeResult')}</span>
    {:else if g.scores}<span class="score">{g.scores[g.mySlot]} : {g.scores[g.mySlot === 0 ? 1 : 0]}</span>{/if}
    {#if g.myTurn && g.status === 'active'}<span class="badge turn">{t('home.turnBadge')}</span>{/if}
  </a>
{/snippet}

<style>
  .intro { margin-bottom: 1rem; text-align: center; }
  .intro h1 { font-size: 1.4rem; margin: 0 0 0.25rem; }
  .intro p { margin: 0; }
  .play { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
  .play > * { display: flex; align-items: center; justify-content: center; min-height: 3.6rem; }
  .last { margin: 0; }
  .games { padding: 0.75rem; }
  .games h2 { margin: 0 0 0.25rem; }
  .games ul { list-style: none; margin: 0; padding: 0; }
  .games li + li { border-top: 1px solid var(--border); }
  .game { display: flex; align-items: center; gap: 0.6rem; min-height: 52px; padding: 0.25rem 0; text-decoration: none; color: var(--text); }
  .game :global(.avatar) { flex: none; }
  .who { flex: 1; display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
  .who strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sub { font-size: 0.8rem; }
  .more { width: 100%; margin-top: 0.5rem; padding: 0.5rem; }
  .links { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .contribute { flex: 1; display: flex; align-items: center; justify-content: center; min-height: 44px; font-size: 0.875rem; }
  .search { display: flex; align-items: center; justify-content: center; gap: 1.25rem; padding: 0.5rem 0; }
  .search .me { line-height: 0; animation: search-bob 2.4s ease-in-out infinite; }
  .search .vs { font-weight: 900; color: var(--primary); }
  .unknown { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: var(--border); color: var(--muted); font-size: 1.7rem; font-weight: 900; animation: search-pulse 1.6s ease-in-out infinite; }
  @keyframes search-bob { 0%, 100% { transform: none; } 50% { transform: translateY(-5px); } }
  @keyframes search-pulse { 0%, 100% { transform: scale(1); opacity: 0.75; } 50% { transform: scale(1.08); opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    .search .me, .unknown { animation: none; }
  }
  .score { font-weight: 800; font-variant-numeric: tabular-nums; }
</style>
