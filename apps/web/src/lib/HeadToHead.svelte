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
    <span>{t('h2h.title', { name })}</span>
    <strong class="score">{record.won} : {record.lost}</strong>
  </div>
  <div class="split" aria-hidden="true">
    {#each parts as part (part.kind)}
      {#if part.n}<span class={part.kind} style:flex-grow={part.n}></span>{/if}
    {/each}
  </div>
  <!-- Sichtbar nur mit Unentschieden: Ohne sie sagt „3 : 2“ schon alles. -->
  <span class={record.drawn ? 'muted small' : 'hidden'}>{t('h2h.detail', { won: record.won, drawn: record.drawn, lost: record.lost })}</span>
</div>

<style>
  .record { display: flex; flex-direction: column; gap: 0.35rem; }
  .score { font-size: 1.15rem; font-variant-numeric: tabular-nums; }
  .split { display: flex; gap: 3px; height: 6px; }
  .split span { flex-basis: 0; border-radius: 99px; }
  .won { background: var(--primary); }
  .drawn { background: var(--muted); opacity: 0.5; }
  .lost { background: #f59e0b; }
  /* Die Aufschlüsselung mit den Unentschieden liest nur die Sprachausgabe vor; sichtbar ist der Balken. */
  .hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
