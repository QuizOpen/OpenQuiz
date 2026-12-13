<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type Leaderboard } from '#lib/api.ts';
  import Avatar from '#lib/Avatar.svelte';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';

  type Kind = Leaderboard['kind'];
  const TABS: { kind: Kind; label: () => string; unit: () => string }[] = [
    { kind: 'weekly', label: () => t('lb.weekly'), unit: () => 'XP' },
    { kind: 'elo', label: () => t('lb.elo'), unit: () => 'Elo' },
    { kind: 'authors', label: () => t('lb.authors'), unit: () => t('lb.contributions') },
  ];

  const fromUrl = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('kind');
  let kind = $state<Kind>(TABS.some((tab) => tab.kind === fromUrl) ? (fromUrl as Kind) : 'weekly');
  let securedOnly = $state(false);
  let board = $state<Leaderboard | null>(null);
  let error = $state('');
  let loading = $state(true);

  const unit = $derived(TABS.find((tab) => tab.kind === kind)!.unit());

  async function load() {
    loading = true;
    try {
      board = await api('GET', '/leaderboards/:kind', { params: { kind }, query: { securedOnly: securedOnly ? 1 : undefined } });
      error = '';
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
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
    kind === 'weekly' ? t('lb.resetWeekly') : kind === 'elo' ? t('lb.resetElo') : t('lb.resetAuthors'),
  );
</script>

<div class="stack">
  <h1>{t('lb.title')}</h1>
  <div class="row wrap" role="tablist">
    {#each TABS as tab (tab.kind)}
      <button role="tab" aria-selected={kind === tab.kind} class:secondary={kind !== tab.kind} onclick={() => pick(tab.kind)}>{tab.label()}</button>
    {/each}
  </div>
  <label class="row check">
    <input type="checkbox" bind:checked={securedOnly} onchange={load} disabled={kind === 'authors'} />
    <span>{t('lb.securedOnly')}</span>
  </label>
  <p class="muted">{resetInfo} {#if kind !== 'authors'}{t('lb.minGames', { n: board?.minGames ?? 3 })}{/if}</p>

  {#if error}<p class="error">{error}</p>{/if}
  {#if loading}<p class="muted">{t('common.loading')}</p>
  {:else if board}
    <ol class="list">
      {#each board.entries as e (e.accountId)}
        <li class="card row between" class:me={e.isMe}>
          <span class="row who"><span class="rank">{e.rank}</span><Avatar id={e.accountId} avatar={e.avatar} flame={e.flame} size={36} /><strong class="nick">{e.nickname}</strong>{#if e.isGuest}<span class="badge">{t('common.guest')}</span>{/if}</span>
          <span class="val">{e.value} {unit}</span>
        </li>
      {:else}
        <li class="muted">{t('lb.empty')}</li>
      {/each}
    </ol>
    {#if board.me && !board.entries.some((e) => e.isMe)}
      <div class="card row between me">
        <span class="row who"><span class="rank">{board.me.rank}</span><Avatar id={board.me.accountId} avatar={board.me.avatar} flame={board.me.flame} size={36} /><strong class="nick">{board.me.nickname}</strong> <span class="muted">({t('common.you')})</span></span>
        <span class="val">{board.me.value} {unit}</span>
      </div>
    {/if}
  {/if}
  <a class="button secondary" href="/">{t('common.back')}</a>
</div>

<style>
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .me { border-color: var(--primary); }
  .rank { display: inline-block; min-width: 2rem; font-weight: 800; color: var(--muted); font-variant-numeric: tabular-nums; }
  .who { min-width: 0; }
  .nick { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .val { font-weight: 700; flex: none; font-variant-numeric: tabular-nums; }
  .check { font-weight: 400; }
  .check input { width: 1.2rem; height: 1.2rem; }
</style>
