<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type Leaderboard } from '#lib/api.ts';
  import Avatar from '#lib/Avatar.svelte';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';

  type Kind = 'weekly' | 'elo';
  const UNIT: Record<Kind, string> = { weekly: 'XP', elo: 'Elo' };

  let boards = $state<Partial<Record<Kind, Leaderboard>>>({});
  let kind = $state<Kind>('weekly');
  let failed = $state(false);

  /** Von außen aufrufbar, z. B. nach einer beendeten Partie. */
  export async function refresh() {
    try {
      const [weekly, elo] = await Promise.all([
        api('GET', '/leaderboards/:kind', { params: { kind: 'weekly' } }),
        api('GET', '/leaderboards/:kind', { params: { kind: 'elo' } }),
      ]);
      boards = { weekly, elo };
      failed = false;
    } catch {
      failed = true;
    }
  }

  onMount(refresh);

  const board = $derived(boards[kind]);
  // Eigene Umgebung (±2), sonst als Vorschau die Spitze der Liste.
  const rows = $derived(board ? (board.around.length ? board.around : board.entries.slice(0, 5)) : []);
  const gamesLeft = $derived(Math.max(0, (board?.minGames ?? 3) - (session.account?.gamesPlayed ?? 0)));
</script>

{#if !failed}
  <section class="card stack rank" aria-label={t('rank.yourRank')}>
    <div class="tiles" role="tablist">
      {#each ['weekly', 'elo'] as const as k (k)}
        {@const b = boards[k]}
        <button role="tab" class="tile" aria-selected={kind === k} onclick={() => (kind = k)}>
          <span class="tlabel">{t(k === 'weekly' ? 'rank.weekly' : 'rank.elo')}</span>
          <span class="tvalue">
            {#if !b}…{:else if b.me}<strong>{b.me.rank}</strong><span class="muted"> / {b.total}</span>{:else}<span class="muted">– / {b.total}</span>{/if}
          </span>
        </button>
      {/each}
    </div>

    <a class="list" href={`/leaderboard?kind=${kind}`} aria-label={t('rank.openAll')}>
      {#if board && !board.me}
        <p class="muted hint">
          {#if gamesLeft > 0}{t('rank.gamesLeft', { n: gamesLeft })}
          {:else if kind === 'weekly'}{t('rank.noXpThisWeek')}
          {:else}{t('rank.soon')}{/if}
        </p>
      {/if}
      {#each rows as e (e.accountId)}
        <div class="entry" class:me={e.isMe}>
          <span class="pos">{e.rank}.</span>
          <span class="name"><Avatar id={e.accountId} avatar={e.avatar} flame={e.flame} size={26} />{e.nickname}{#if e.isGuest}<span class="badge">{t('common.guest')}</span>{/if}</span>
          <span class="val">{e.value} {UNIT[kind]}</span>
        </div>
      {:else}
        {#if board}<p class="muted hint">{t('rank.empty')}</p>{/if}
      {/each}
      <span class="more">{t('rank.all')}</span>
    </a>
  </section>
{/if}

<style>
  .rank { gap: 0.75rem; }
  .tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
  .tile { display: grid; gap: 0.15rem; text-align: left; background: var(--bg); color: var(--text); border: 1px solid transparent; border-radius: 10px; padding: 0.6rem 0.75rem; font-weight: 400; }
  .tile[aria-selected='true'] { border-color: var(--primary); }
  .tlabel { font-size: 0.8rem; color: var(--muted); }
  .tvalue { font-size: 1.35rem; font-variant-numeric: tabular-nums; }
  .tvalue strong { font-weight: 800; }
  .list { display: grid; gap: 0.15rem; text-decoration: none; color: var(--text); border-radius: 10px; padding: 0.25rem; margin: -0.25rem; }
  .list:hover { background: var(--bg); }
  .entry { display: grid; grid-template-columns: 2.5rem 1fr auto; gap: 0.5rem; align-items: center; padding: 0.35rem 0.5rem; border-radius: 8px; font-variant-numeric: tabular-nums; }
  .entry.me { background: var(--primary); color: var(--primary-text); font-weight: 700; }
  .entry.me .badge { background: rgb(255 255 255 / 0.25); color: inherit; }
  .pos { color: inherit; opacity: 0.75; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: flex; gap: 0.35rem; align-items: center; }
  .val { font-size: 0.9rem; }
  .hint { margin: 0.25rem 0.5rem; font-size: 0.9rem; }
  .more { justify-self: end; font-size: 0.85rem; color: var(--primary); padding: 0.25rem 0.5rem; }
</style>
