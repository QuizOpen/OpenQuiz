<script lang="ts">
  import type { GameDetail } from './api';
  import { t } from './i18n.svelte';

  /** Die Bilanz gegen den Gegner beim Ergebnis, als Anlass zur Revanche. */
  let { record, name }: { record: NonNullable<GameDetail['record']>; name: string } = $props();

  const parts = $derived([
    { kind: 'won', n: record.won },
    { kind: 'drawn', n: record.drawn },
    { kind: 'lost', n: record.lost },
  ]);
</script>

<div class="record">
  <div class="row between">
    <strong>{t('h2h.title', { name })}</strong>
    <strong class="score">{record.won} : {record.lost}</strong>
  </div>
  <div class="split" aria-hidden="true">
    {#each parts as part (part.kind)}
      {#if part.n}<span class={part.kind} style:flex-grow={part.n}></span>{/if}
    {/each}
  </div>
  <span class="muted small">{t('h2h.detail', { won: record.won, drawn: record.drawn, lost: record.lost })}</span>
</div>

<style>
  .record { display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 0.75rem; padding: 0.65rem 0.75rem; border: 1px solid var(--border); border-radius: 12px; }
  .score { font-size: 1.25rem; font-variant-numeric: tabular-nums; }
  .split { display: flex; gap: 3px; height: 10px; }
  .split span { flex-basis: 0; border-radius: 99px; }
  .won { background: var(--primary); }
  .drawn { background: var(--muted); opacity: 0.5; }
  .lost { background: #f59e0b; }
  .small { font-size: 0.85rem; }
</style>
