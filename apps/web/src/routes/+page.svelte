<script lang="ts">
  import { goto } from '$app/navigation';
  import { avatarOf, flameDays, GAME_CONFIG, nextUnlock } from '@openquiz/core';
  import { onMount } from 'svelte';
  import { ApiError, api, APP_MODE, DEFAULT_APP_SERVER, serverUrl, setServerUrl, type GameSummary, type PlayerStats } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import NotifyButton from '#lib/NotifyButton.svelte';
  import NotifyPrompt from '#lib/NotifyPrompt.svelte';
  import { watchTurns } from '#lib/notifications.svelte.ts';
  import RankCard from '#lib/RankCard.svelte';
  import Avatar from '#lib/Avatar.svelte';
  import StreakCard from '#lib/StreakCard.svelte';
  import LevelMedal from '#lib/LevelMedal.svelte';
  import { unlockName, withUnlock } from '#lib/unlocks.ts';
  import { i18n, languageName, rulesPath, t } from '#lib/i18n.svelte.ts';
  import { pct } from '#lib/stats.ts';
  import { isBot } from '#lib/bot.ts';

  /** So viele Partien zeigen die gekürzten Listen zugeklappt. */
  const COLLAPSED = 3;
  /** So viele beendete zeigt die Liste aufgeklappt; die wartenden zeigt sie dann alle. */
  const FINISHED_EXPANDED = 10;

  let games = $state<GameSummary[]>([]);
  let allWaiting = $state(false);
  let allFinished = $state(false);
  /** Kurzstatistik für die Startseite; fehlt sie (Netz, Fehler), erscheint die Karte einfach nicht. */
  let stats = $state<PlayerStats | null>(null);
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
        void api('GET', '/me/stats').then((s) => (stats = s), () => {});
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

  const unlock = $derived(session.account ? nextUnlock(session.account.level.level) : null);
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
    if (g.status === 'cancelled') return g.lapsed ? t('home.lapsed') : t('home.cancelled');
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
    <div class="card stack">
      <div class="row wrap">
        <a class="button" href="/invite">{t('home.playFriend')}</a>
        {#if searching}
          <button class="secondary" onclick={cancelSearch}>{t('home.cancelSearch')}</button>
        {:else}
          <button class="secondary" onclick={findRandom}>{t('common.randomOpponent')}</button>
        {/if}
      </div>
      {#if searching}
        <div class="search" aria-hidden="true">
          <span class="me"><Avatar id={session.account.id} avatar={session.account.avatar} flame={flameDays(session.account.streakDays)} size={56} /></span>
          <span class="vs">VS</span>
          <span class="unknown">?</span>
        </div>
        <p class="muted">{t('home.searching', { language: languageName(i18n.lang) })}</p>
      {/if}
      {#if error || loadError}<p class="error">{error || loadError}</p>{/if}
    </div>

    {#if session.account.isGuest && (session.account.gamesPlayed >= 1 || atGuestLimit)}
      <div class="card stack">
        <h2>{t('home.secureTitle')}</h2>
        <p class="muted">{t('home.secureText')}</p>
        <p class="muted">{t('home.guestLimit', { guest: GAME_CONFIG.maxActiveGamesGuest, registered: GAME_CONFIG.maxActiveGamesRegistered })}</p>
        <a class="button secondary" href="/login">{t('home.secureButton')}</a>
      </div>
    {/if}

    {#if waitingForOpponent.length || invites.length}<NotifyPrompt />{/if}

    {#if newResults.length}
      <section class="stack">
        <h2>{t('home.newResults')}</h2>
        {#each newResults as g (g.id)}
          {@render gameCard(g)}
        {/each}
      </section>
    {/if}
    {#if myTurn.length}
      <section class="stack">
        <h2>{t('home.yourTurn')}</h2>
        {#each myTurn as g (g.id)}
          {@render gameCard(g)}
        {/each}
      </section>
    {/if}
    {#if session.account.streakDays > 0}<StreakCard account={session.account} />{/if}
    {#if waitingForOpponent.length}
      <section class="stack">
        <h2>{t('home.waitingForOpponent')}</h2>
        {@render shortList(waitingForOpponent, waitingForOpponent.length, allWaiting, () => (allWaiting = !allWaiting))}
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
        {@render shortList(finished, FINISHED_EXPANDED, allFinished, () => (allFinished = !allFinished))}
      </section>
    {/if}
    {#if !games.length}
      <p class="muted">{t('home.noGames')}</p>
    {/if}

    <RankCard />

    {#if stats}
      <section class="card stack" aria-label={t('ps.compact')}>
        <h2>{t('ps.compact')}</h2>
        <div class="kpis">
          <div class="kpi"><span class="kvalue">{stats.played}</span><span class="klabel">{t('ps.played')}</span></div>
          <div class="kpi"><span class="kvalue">{pct(stats.played ? stats.won / stats.played : null)}</span><span class="klabel">{t('ps.winRate')}</span></div>
          <div class="kpi"><span class="kvalue">{pct(stats.accuracy)}</span><span class="klabel">{t('ps.accuracyShort')}</span></div>
        </div>
        <a class="button secondary" href="/stats">{t('ps.more')}</a>
      </section>
    {/if}

    <div class="card stack">
      <div class="row profile-head">
        <a class="avatar-link" href="/avatar" aria-label={t('menu.changeAvatar')} title={t('menu.changeAvatar')}>
          <Avatar id={session.account.id} avatar={session.account.avatar} flame={flameDays(session.account.streakDays)} size={56} />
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
      {#if unlock}
        <div class="row between">
          <span class="muted small">{t('unlock.next', { level: unlock.level, name: unlockName(unlock) })}</span>
          <span class="next"><Avatar spec={withUnlock(avatarOf(session.account.id, session.account.avatar), unlock)} size={30} /></span>
        </div>
      {/if}
      <p class="muted">
        {t(`role.${session.role}` as const)} · Elo {session.account.elo} · {t('common.games', { n: session.account.gamesPlayed })}
      </p>
      {#if session.account.isGuest}
        <a class="button" href="/login">{t('menu.login')}</a>
      {/if}
      {#if !APP_MODE}<div class="row wrap"><NotifyButton /></div>{/if}
    </div>

    <a class="button secondary" href="/contribute">{t('home.contribute')}</a>
  </div>
  <LevelMedal />
{/if}

{#snippet shortList(list: GameSummary[], max: number, expanded: boolean, toggle: () => void)}
  {#each list.slice(0, expanded ? max : COLLAPSED) as g (g.id)}
    {@render gameCard(g)}
  {/each}
  {#if list.length > COLLAPSED}
    <button class="secondary" aria-expanded={expanded} onclick={toggle}>
      {expanded ? t('home.showLess') : t('home.showMore', { n: Math.min(list.length, max) - COLLAPSED })}
    </button>
  {/if}
{/snippet}

{#snippet gameCard(g: GameSummary)}
  <a class="card row between game" href={`/game/${g.id}`}>
    <div class="row who">
      <Avatar id={g.opponent?.id ?? null} avatar={g.opponent?.avatar ?? null} flame={g.opponent?.flame ?? 0} size={44} />
      <div class="who-text">
      <strong>{g.opponent?.nickname ?? (g.status === 'waiting' ? t('home.waitingForPlayer') : t('common.deletedPlayer'))}</strong>
      <div class="muted">
        {#if g.newResult}{t('home.gameOver')}{:else if g.status === 'finished' || g.status === 'forfeited' || g.status === 'cancelled'}{resultLabel(g)}{:else if g.status === 'waiting'}{t('home.inviteOpen')}{:else}{g.mode === 'random' ? t('common.randomOpponent') : t('home.friend')}{/if}
        {#if g.rematched && !g.newResult}<span class="badge">{t('home.rematched')}</span>{/if}
      </div>
      </div>
    </div>
    <div class="row">
      {#if g.newResult}<span class="badge turn">{t('home.seeResult')}</span>
      {:else if g.scores}<span class="score">{g.scores[g.mySlot]} : {g.scores[g.mySlot === 0 ? 1 : 0]}</span>{/if}
      {#if g.myTurn && g.status === 'active'}<span class="badge turn">{t('home.turnBadge')}</span>{/if}
    </div>
  </a>
{/snippet}

<style>
  .intro { margin-bottom: 1rem; text-align: center; }
  .intro h1 { font-size: 1.4rem; margin: 0 0 0.25rem; }
  .intro p { margin: 0; }
  .bar { height: 8px; border-radius: 99px; background: var(--border); overflow: hidden; }
  .fill { height: 100%; background: var(--primary); }
  .game { text-decoration: none; color: var(--text); }
  .who { gap: 0.75rem; min-width: 0; }
  .who-text { min-width: 0; }
  .profile-head { gap: 0.75rem; }
  .profile-head h2 { margin: 0; }
  .avatar-link { line-height: 0; border-radius: 50%; }
  .small { font-size: 0.85rem; }
  .next { padding: 0.25rem 0.4rem; line-height: 0; }
  .search { display: flex; align-items: center; justify-content: center; gap: 1.25rem; padding: 0.5rem 0; }
  .search .me { line-height: 0; animation: search-bob 2.4s ease-in-out infinite; }
  .search .vs { font-weight: 900; color: var(--primary); }
  .unknown { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: var(--border); color: var(--muted); font-size: 1.7rem; font-weight: 900; animation: search-pulse 1.6s ease-in-out infinite; }
  @keyframes search-bob { 0%, 100% { transform: none; } 50% { transform: translateY(-5px); } }
  @keyframes search-pulse { 0%, 100% { transform: scale(1); opacity: 0.75; } 50% { transform: scale(1.08); opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    .search .me, .unknown { animation: none; }
  }
  .kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; }
  .kpi { display: grid; gap: 0.1rem; background: var(--bg); border-radius: 10px; padding: 0.6rem 0.75rem; }
  .kvalue { font-size: 1.5rem; font-weight: 800; font-variant-numeric: tabular-nums; }
  .klabel { font-size: 0.8rem; color: var(--muted); }
  .score { font-weight: 800; font-variant-numeric: tabular-nums; }
</style>
