<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type Leaderboard } from '$lib/api';
  import { session } from '$lib/session.svelte';

  type Kind = Leaderboard['kind'];
  const TABS: { kind: Kind; label: string; unit: string }[] = [
    { kind: 'weekly', label: 'Diese Woche', unit: 'XP' },
    { kind: 'elo', label: 'Gesamt (Elo)', unit: 'Elo' },
    { kind: 'authors', label: 'Autoren', unit: 'Beiträge' },
  ];

  const fromUrl = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('kind');
  let kind = $state<Kind>(TABS.some((t) => t.kind === fromUrl) ? (fromUrl as Kind) : 'weekly');
  let securedOnly = $state(false);
  let board = $state<Leaderboard | null>(null);
  let error = $state('');
  let loading = $state(true);

  const unit = $derived(TABS.find((t) => t.kind === kind)!.unit);

  async function load() {
    loading = true;
    try {
      board = await api<Leaderboard>('GET', `/leaderboards/${kind}${securedOnly ? '?securedOnly=1' : ''}`);
      error = '';
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
    loading = false;
  }

  onMount(async () => {
    await session.ensure().catch(() => {});
    await load();
  });

  function pick(k: Kind) {
    kind = k;
    void load();
  }

  const resetInfo = $derived(
    kind === 'weekly' ? 'Wird jeden Montag um 0 Uhr zurückgesetzt.' : kind === 'elo' ? 'Nur Zufallsgegner-Partien verändern die Wertung.' : 'Zählt angenommene Fragen und Korrekturen.',
  );
</script>

<div class="stack">
  <h1>Ranglisten</h1>
  <div class="row wrap" role="tablist">
    {#each TABS as t (t.kind)}
      <button role="tab" aria-selected={kind === t.kind} class:secondary={kind !== t.kind} onclick={() => pick(t.kind)}>{t.label}</button>
    {/each}
  </div>
  <label class="row check">
    <input type="checkbox" bind:checked={securedOnly} onchange={load} disabled={kind === 'authors'} />
    <span>Nur gesicherte Konten</span>
  </label>
  <p class="muted">{resetInfo} {#if kind !== 'authors'}Du erscheinst nach {board?.minGames ?? 10} gespielten Partien.{/if}</p>

  {#if error}<p class="error">{error}</p>{/if}
  {#if loading}<p class="muted">Lade …</p>
  {:else if board}
    <ol class="list">
      {#each board.entries as e (e.accountId)}
        <li class="card row between" class:me={e.isMe}>
          <span class="row"><span class="rank">{e.rank}</span> <strong>{e.nickname}</strong>{#if e.isGuest}<span class="badge">Gast</span>{/if}</span>
          <span class="val">{e.value} {unit}</span>
        </li>
      {:else}
        <li class="muted">Noch niemand in dieser Liste. Spiel ein paar Partien!</li>
      {/each}
    </ol>
    {#if board.me && !board.entries.some((e) => e.isMe)}
      <div class="card row between me">
        <span class="row"><span class="rank">{board.me.rank}</span> <strong>{board.me.nickname}</strong> <span class="muted">(du)</span></span>
        <span class="val">{board.me.value} {unit}</span>
      </div>
    {/if}
  {/if}
  <a href="/">Zurück</a>
</div>

<style>
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .me { border-color: var(--primary); }
  .rank { display: inline-block; min-width: 2rem; font-weight: 800; color: var(--muted); font-variant-numeric: tabular-nums; }
  .val { font-weight: 700; font-variant-numeric: tabular-nums; }
  .check { font-weight: 400; }
  .check input { width: 1.2rem; height: 1.2rem; }
</style>
