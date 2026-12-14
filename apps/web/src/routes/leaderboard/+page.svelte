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

  /** Die eigene Umgebung (zwei davor, zwei dahinter), soweit sie nicht schon in der Liste steht. */
  const neighbours = $derived.by(() => {
    const b = board;
    if (!b?.me || b.entries.some((e) => e.isMe)) return [];
    return b.around.filter((a) => !b.entries.some((e) => e.accountId === a.accountId));
  });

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

  /** Warum man in Wochen- oder Gesamtrangliste (noch) keinen Platz hat. */
  const gamesLeft = $derived(Math.max(0, (board?.minGames ?? 3) - (session.account?.gamesPlayed ?? 0)));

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
    {#if kind !== 'authors' && session.account && !board.me}
      <p class="card muted unranked">
        {#if gamesLeft > 0}{t('rank.gamesLeft', { n: gamesLeft })}
        {:else if kind === 'weekly'}{t('rank.noXpThisWeek')}
        {:else}{t('rank.soon')}{/if}
      </p>
    {/if}
    <ol class="list">
      {#each board.entries as e (e.accountId)}
        {@render row(e)}
      {:else}
        <li class="muted">{t('lb.empty')}</li>
      {/each}
    </ol>
    <!-- Wer nicht in der Spitze steht, sieht sich mit den Nachbarn davor und dahinter. -->
    {#if neighbours.length}
      <ol class="list around">
        {#each neighbours as e (e.accountId)}
          {@render row(e)}
        {/each}
      </ol>
    {/if}
  {/if}
  <a class="button secondary" href="/">{t('common.back')}</a>
</div>

{#snippet row(e: Leaderboard['entries'][number])}
  <li class="card row between" class:me={e.isMe}>
    <span class="row who"><span class="rank">{e.rank}</span><Avatar id={e.accountId} avatar={e.avatar} flame={e.flame} size={36} /><strong class="nick">{e.nickname}</strong>{#if e.isMe}<span class="muted">({t('common.you')})</span>{:else if e.isGuest}<span class="badge">{t('common.guest')}</span>{/if}</span>
    <span class="val">{e.value} {unit}</span>
  </li>
{/snippet}

<style>
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .me { border-color: var(--primary); }
  .around { margin-top: 0.75rem; }
  .rank { display: inline-block; min-width: 2rem; font-weight: 800; color: var(--muted); font-variant-numeric: tabular-nums; }
  .who { min-width: 0; }
  .nick { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .val { font-weight: 700; flex: none; font-variant-numeric: tabular-nums; }
  .check { font-weight: 400; }
  .unranked { margin: 0; }
  .check input { width: 1.2rem; height: 1.2rem; }
</style>
