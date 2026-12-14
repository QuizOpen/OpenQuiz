<script lang="ts">
  import type { ApiOutput } from './api';
  import { languageName, t } from './i18n.svelte';

  /** Je Club eine Zeile mit dem Stand dieser Woche: Rang und Punkte. */
  let { clubs, language = false }: { clubs: ApiOutput<'GET', '/clubs'>['clubs']; language?: boolean } = $props();
</script>

<ul>
  {#each clubs as club (club.id)}
    <li>
      <a href={`/club/${club.id}`}>
        <span class="text">
          <strong class="name">{club.name}</strong>
          {#if language}<span class="muted language">{languageName(club.language)}</span>{/if}
        </span>
        <span class="muted small">{club.weekRank === null ? '–' : t('club.rankOf', { rank: club.weekRank, total: club.memberCount })}</span>
        <span class="points">{t('club.points', { n: club.weekPoints })}</span>
        <span class="muted chevron" aria-hidden="true">›</span>
      </a>
    </li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  li + li { border-top: 1px solid var(--border); }
  a { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; text-decoration: none; color: var(--text); }
  .text { flex: 1; display: flex; flex-direction: column; min-width: 0; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .language { font-size: 0.8rem; }
  .points { min-width: 4.75rem; text-align: right; font-size: 0.875rem; font-variant-numeric: tabular-nums; }
  .small { font-size: 0.875rem; }
  .chevron { font-size: 1.25rem; }
</style>
