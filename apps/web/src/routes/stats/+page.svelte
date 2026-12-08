<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type PlayerStats } from '#lib/api.ts';
  import Avatar from '#lib/Avatar.svelte';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';
  import { pct } from '#lib/stats.ts';

  type Opponent = PlayerStats['mostWonAgainst'][number];

  let stats = $state<PlayerStats | null>(null);
  let error = $state('');
  let loading = $state(true);

  onMount(async () => {
    try {
      await session.ensure();
      stats = await api('GET', '/me/stats');
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    } finally {
      loading = false;
    }
  });

  const share = (n: number) => (stats && stats.played ? pct(n / stats.played) : pct(null));
  const tiles = $derived(
    stats
      ? [
          { key: 'won', label: t('ps.won'), n: stats.won },
          { key: 'lost', label: t('ps.lost'), n: stats.lost },
          { key: 'drawn', label: t('ps.drawn'), n: stats.drawn },
        ]
      : [],
  );
</script>

<div class="stack">
  <div class="head">
    {#if session.account}<Avatar id={session.account.id} avatar={session.account.avatar} size={56} />{/if}
    <h1>{t('ps.title')}</h1>
  </div>
  {#if error}<p class="error">{error}</p>{/if}
  {#if loading}
    <p class="muted">{t('common.loading')}</p>
  {:else if stats}
    {#if stats.played === 0}
      <p class="card muted">{t('ps.empty')}</p>
    {:else}
      <section class="card stack">
        <div class="played">
          <span class="big">{stats.played}</span>
          <span class="muted">{t('ps.played')}</span>
        </div>
        <div class="tiles">
          {#each tiles as tile (tile.key)}
            <div class="tile {tile.key}">
              <span class="tlabel">{tile.label}</span>
              <span class="tvalue">{tile.n}</span>
              <span class="muted small">{t('ps.rate', { rate: share(tile.n) })}</span>
            </div>
          {/each}
        </div>
        <div class="split" aria-hidden="true">
          {#each tiles as tile (tile.key)}
            {#if tile.n}<span class={tile.key} style:flex-grow={tile.n}></span>{/if}
          {/each}
        </div>
        <p class="muted small">{t('ps.hint')}</p>
      </section>

      <section class="card stack">
        <h2>{t('ps.mostWon')}</h2>
        {@render opponents(stats.mostWonAgainst, 'won', t('ps.noneWon'))}
      </section>
      <section class="card stack">
        <h2>{t('ps.mostLost')}</h2>
        {@render opponents(stats.mostLostAgainst, 'lost', t('ps.noneLost'))}
      </section>
    {/if}
  {/if}
  <a href="/">{t('common.back')}</a>
</div>

{#snippet opponents(list: Opponent[], key: 'won' | 'lost', empty: string)}
  {#if list.length}
    <ol class="list">
      {#each list as o (o.accountId)}
        <li class="entry">
          <span class="face"><Avatar id={o.accountId} avatar={o.avatar} size={40} /></span>
          <span class="name">{o.nickname}{#if o.isGuest}<span class="badge">{t('common.guest')}</span>{/if}</span>
          <span class="count {key}">{o[key]}×</span>
          <span class="muted small record" title={t('ps.recordLabel', { won: o.won, lost: o.lost, drawn: o.drawn })}>
            {t('ps.record', { won: o.won, lost: o.lost, drawn: o.drawn })}
          </span>
        </li>
      {/each}
    </ol>
  {:else}
    <p class="muted">{empty}</p>
  {/if}
{/snippet}

<style>
  .head { display: flex; align-items: center; gap: 0.75rem; }
  .head h1 { margin: 0; }
  .played { display: flex; align-items: baseline; gap: 0.5rem; }
  .big { font-size: 2.25rem; font-weight: 800; font-variant-numeric: tabular-nums; }
  .tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; }
  .tile { display: grid; gap: 0.1rem; background: var(--bg); border-radius: 10px; padding: 0.6rem 0.75rem; }
  .tlabel { font-size: 0.8rem; color: var(--muted); }
  .tvalue { font-size: 1.5rem; font-weight: 800; font-variant-numeric: tabular-nums; }
  .tile.won .tvalue, .count.won { color: var(--ok); }
  .tile.lost .tvalue, .count.lost { color: var(--bad); }
  .split { display: flex; height: 8px; border-radius: 99px; overflow: hidden; gap: 2px; background: var(--border); }
  .split span { flex-basis: 0; }
  .split .won { background: var(--ok); }
  .split .lost { background: var(--bad); }
  .split .drawn { background: var(--muted); }
  .small { font-size: 0.85rem; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.15rem; }
  .entry { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0 0.75rem; align-items: center; padding: 0.4rem 0.5rem; border-radius: 8px; }
  .entry:nth-child(odd) { background: var(--bg); }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: flex; gap: 0.35rem; align-items: center; font-weight: 600; }
  .count { font-weight: 800; font-variant-numeric: tabular-nums; text-align: right; }
  .face { grid-row: span 2; line-height: 0; }
  .record { grid-column: 2 / -1; font-variant-numeric: tabular-nums; }
</style>
