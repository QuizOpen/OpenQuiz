<script lang="ts">
  import { t } from './i18n.svelte';

  /** Münze einer Meisterschaft: Bronze, Silber, Gold; 0 ist der leere Platz. */
  let { tier, size = 30 }: { tier: number; size?: number } = $props();

  /** Anfangsbuchstabe auf der Münze (im Englischen gleich). */
  const LETTERS = ['', 'B', 'S', 'G'];
</script>

<svg class="coin tier{tier}" width={size} height={size} viewBox="0 0 30 30" role="img" aria-label={t(`mastery.tier${tier as 0 | 1 | 2 | 3}`)}>
  <circle cx="15" cy="15" r="12" />
  {#if tier}<text x="15" y="20" text-anchor="middle">{LETTERS[tier]}</text>{/if}
</svg>

<style>
  .coin { flex: none; }
  .coin circle { stroke: #2c2c2a; stroke-width: 1.5; }
  .coin text { font-size: 13px; font-weight: 800; fill: #2c2c2a; }
  .tier0 circle { fill: none; stroke: var(--muted); stroke-dasharray: 3 3; }
  .tier1 circle { fill: #b45309; }
  .tier1 text { fill: #fff; }
  .tier2 circle { fill: #94a3b8; }
  .tier3 circle { fill: #f59e0b; }
</style>
