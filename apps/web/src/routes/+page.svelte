<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { ApiError, api, APP_MODE, serverUrl, setServerUrl, type GameSummary } from '$lib/api';
  import { session } from '$lib/session.svelte';
  import NotifyButton from '$lib/NotifyButton.svelte';

  let games = $state<GameSummary[]>([]);
  let loading = $state(true);
  let error = $state('');
  let searching = $state(false);
  let nicknameInput = $state('');
  let editingName = $state(false);
  let serverInput = $state(serverUrl());
  let poll: ReturnType<typeof setInterval> | undefined;

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : 'Fehler');

  async function load() {
    try {
      games = (await api<{ games: GameSummary[] }>('GET', '/games')).games;
    } catch (e) {
      fail(e);
    }
  }

  onMount(() => {
    (async () => {
      try {
        await session.ensure();
        nicknameInput = session.account?.nickname ?? '';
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

  async function newFriendGame() {
    error = '';
    try {
      const g = await api('POST', '/games');
      await goto(`/game/${g.gameId}`);
    } catch (e) {
      fail(e);
    }
  }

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

  async function saveName() {
    error = '';
    try {
      const res = await api('PATCH', '/me', { nickname: nicknameInput });
      session.account = res.account;
      editingName = false;
    } catch (e) {
      fail(e);
    }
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
    if (g.winner === 'draw') return 'Unentschieden';
    return g.winner === g.mySlot ? 'Gewonnen' : 'Verloren';
  }
</script>

{#if loading}
  <p class="muted">Lade …</p>
{:else if !session.account}
  <div class="card stack">
    <h2>Keine Verbindung</h2>
    <p class="error">{error || session.error}</p>
    {#if APP_MODE}
      <label for="server">Server-Adresse</label>
      <input id="server" bind:value={serverInput} placeholder="https://quiz.example.org" />
      <button onclick={saveServer}>Speichern</button>
    {/if}
  </div>
{:else}
  <div class="stack">
    <div class="card stack">
      <div class="row wrap">
        <button onclick={newFriendGame}>Gegen Freund spielen</button>
        {#if searching}
          <button class="secondary" onclick={cancelSearch}>Suche abbrechen …</button>
        {:else}
          <button class="secondary" onclick={findRandom}>Zufallsgegner</button>
        {/if}
      </div>
      {#if searching}<p class="muted">Wir suchen einen Gegner. Du kannst die Seite offen lassen oder später zurückkommen.</p>{/if}
      {#if error}<p class="error">{error}</p>{/if}
    </div>

    {#if session.account.isGuest && session.account.gamesPlayed >= 1}
      <div class="card stack">
        <h2>Konto sichern</h2>
        <p class="muted">Du spielst als Gast. Sichere dein Konto per E-Mail, damit du deinen Fortschritt nicht verlierst.</p>
        <a class="button secondary" href="/login">Per E-Mail sichern</a>
      </div>
    {/if}

    {#if myTurn.length}
      <section class="stack">
        <h2>Du bist dran</h2>
        {#each myTurn as g (g.id)}
          {@render gameCard(g)}
        {/each}
      </section>
    {/if}
    {#if waitingForOpponent.length}
      <section class="stack">
        <h2>Warten auf Gegner</h2>
        {#each waitingForOpponent as g (g.id)}
          {@render gameCard(g)}
        {/each}
      </section>
    {/if}
    {#if invites.length}
      <section class="stack">
        <h2>Offene Einladungen</h2>
        {#each invites as g (g.id)}
          {@render gameCard(g)}
        {/each}
      </section>
    {/if}
    {#if finished.length}
      <section class="stack">
        <h2>Beendet</h2>
        {#each finished.slice(0, 10) as g (g.id)}
          {@render gameCard(g)}
        {/each}
      </section>
    {/if}
    {#if !games.length}
      <p class="muted">Noch keine Partien. Starte eine gegen einen Freund oder einen Zufallsgegner.</p>
    {/if}

    <div class="card row wrap">
      <a class="button secondary" href="/leaderboard">Ranglisten</a>
      <a class="button secondary" href="/contribute">Fragen beisteuern</a>
      {#if session.role === 'reviewer' || session.role === 'admin'}<a class="button secondary" href="/review">Review</a>{/if}
      {#if session.role === 'admin'}<a class="button secondary" href="/admin">Administration</a>{/if}
    </div>

    <div class="card stack">
      <h2>Profil</h2>
      <div class="row between">
        <strong>Level {session.account.level.level}</strong>
        <span class="muted">{session.account.level.into}/{session.account.level.span} XP</span>
      </div>
      <div class="bar" role="progressbar" aria-label="Fortschritt zum nächsten Level" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(session.account.level.fraction * 100)}>
        <div class="fill" style="width: {session.account.level.fraction * 100}%"></div>
      </div>
      <p class="muted">
        {{ player: 'Spieler', author: 'Autor', reviewer: 'Reviewer', admin: 'Admin' }[session.role]} · Elo {session.account.elo} · {session.account.gamesPlayed} Partien
        {#if session.account.streakDays > 0}· 🔥 {session.account.streakDays} {session.account.streakDays === 1 ? 'Tag' : 'Tage'} in Folge{session.account.playedToday ? '' : ' – spiel heute, um sie zu halten'}{/if}
      </p>
      {#if editingName}
        <label for="nick">Spitzname</label>
        <input id="nick" bind:value={nicknameInput} maxlength="24" />
        <div class="row"><button onclick={saveName}>Speichern</button><button class="secondary" onclick={() => (editingName = false)}>Abbrechen</button></div>
      {:else}
        <div class="row wrap">
          <button class="secondary" onclick={() => (editingName = true)}>Spitznamen ändern</button>
          {#if session.account.isGuest}<a class="button secondary" href="/login">Anmelden</a>{:else}
            <button class="secondary" onclick={async () => { await session.logout(); location.href = '/'; }}>Abmelden</button>
          {/if}
        </div>
      {/if}
      {#if !APP_MODE}<div class="row wrap"><NotifyButton /></div>{/if}
      {#if APP_MODE}
        <label for="server2">Server</label>
        <div class="row"><input id="server2" bind:value={serverInput} /><button class="secondary" onclick={saveServer}>Ändern</button></div>
      {/if}
    </div>
  </div>
{/if}

{#snippet gameCard(g: GameSummary)}
  <a class="card row between game" href={`/game/${g.id}`}>
    <div>
      <strong>{g.opponent?.nickname ?? (g.status === 'waiting' ? 'Wartet auf Mitspieler' : 'Gelöschter Spieler')}</strong>
      <div class="muted">
        {#if g.status === 'finished' || g.status === 'forfeited'}{resultLabel(g)}{:else if g.status === 'waiting'}Einladung offen{:else}{g.mode === 'random' ? 'Zufallsgegner' : 'Freund'}{/if}
      </div>
    </div>
    <div class="row">
      {#if g.scores}<span class="score">{g.scores[g.mySlot]} : {g.scores[g.mySlot === 0 ? 1 : 0]}</span>{/if}
      {#if g.myTurn && g.status === 'active'}<span class="badge turn">Dran</span>{/if}
    </div>
  </a>
{/snippet}

<style>
  .bar { height: 8px; border-radius: 99px; background: var(--border); overflow: hidden; }
  .fill { height: 100%; background: var(--primary); }
  .game { text-decoration: none; color: var(--text); }
  .score { font-weight: 800; font-variant-numeric: tabular-nums; }
</style>
