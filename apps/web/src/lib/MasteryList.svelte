<script lang="ts">
  import { MASTERY_TIERS, masteryTier, nextMasteryAt } from '@openquiz/core';
  import type { PlayerStats } from './api';
  import CategoryIcon from './CategoryIcon.svelte';
  import { categoryName, t } from './i18n.svelte';

  /** Kategorie-Meisterschaft: je Kategorie der Weg zur nächsten Stufe, die mit den meisten richtigen Antworten zuerst. */
  let { categories }: { categories: PlayerStats['categories'] } = $props();

  const rows = $derived(
    categories
      .map((c) => ({ ...c, label: categoryName(c.categoryId, c.name), tier: masteryTier(c.correct), next: nextMasteryAt(c.correct) }))
      .sort((a, b) => b.correct - a.correct || a.label.localeCompare(b.label)),
  );
  /** Anfangsbuchstabe auf der Münze: Bronze, Silber, Gold (im Englischen gleich). */
  const LETTERS = ['', 'B', 'S', 'G'];
</script>

<section class="card stack">
  <h2>{t('mastery.title')}</h2>
  <p class="muted small">{t('mastery.hint', { bronze: MASTERY_TIERS[0], silver: MASTERY_TIERS[1], gold: MASTERY_TIERS[2] })}</p>
  <ol>
    {#each rows as c (c.categoryId)}
      <li>
        <CategoryIcon id={c.categoryId} size={30} />
        <div class="body">
          <div class="row between">
            <span class="name">{c.label}</span>
            <span class="muted small count">{c.next === null ? t('mastery.done', { n: c.correct }) : `${c.correct} / ${c.next}`}</span>
          </div>
          <span class="meter" class:done={c.next === null} aria-hidden="true"><span style:width="{c.next === null ? 100 : (c.correct / c.next) * 100}%"></span></span>
        </div>
        <svg class="coin tier{c.tier}" width="30" height="30" viewBox="0 0 30 30" role="img" aria-label={t(`mastery.tier${c.tier as 0 | 1 | 2 | 3}`)}>
          <circle cx="15" cy="15" r="12" />
          {#if c.tier}<text x="15" y="20" text-anchor="middle">{LETTERS[c.tier]}</text>{/if}
        </svg>
      </li>
    {/each}
  </ol>
</section>

<style>
  h2, p { margin: 0; }
  ol { display: grid; gap: 0.75rem; margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: center; gap: 0.65rem; }
  .body { display: grid; flex: 1; gap: 0.25rem; min-width: 0; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; font-weight: 600; font-size: 0.9rem; }
  .count { flex: none; font-variant-numeric: tabular-nums; }
  .small { font-size: 0.8rem; }
  .meter { display: block; height: 6px; overflow: hidden; border-radius: 99px; background: var(--border); }
  .meter span { display: block; height: 100%; background: var(--primary); }
  .meter.done span { background: #f59e0b; }
  .coin { flex: none; }
  .coin circle { stroke: #2c2c2a; stroke-width: 1.5; }
  .coin text { font-size: 13px; font-weight: 800; fill: #2c2c2a; }
  .tier0 circle { fill: none; stroke: var(--muted); stroke-dasharray: 3 3; }
  .tier1 circle { fill: #b45309; }
  .tier1 text { fill: #fff; }
  .tier2 circle { fill: #94a3b8; }
  .tier3 circle { fill: #f59e0b; }
</style>
