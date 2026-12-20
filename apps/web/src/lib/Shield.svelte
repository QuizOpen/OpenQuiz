<script lang="ts">
  /** Ein Schutztag der Serie: gefüllt, wenn er bereitliegt oder einen Tag überbrückt hat. */
  let { full, size = 22 }: { full: boolean; size?: number } = $props();
</script>

<svg class="shield" class:full width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
  <path d="M12 3l8 3v6c0 4.5 -3.4 8 -8 9c-4.6 -1 -8 -4.5 -8 -9v-6z" />
  {#if full}<path class="check" d="M8.5 12l2.5 2.5l4.5 -5" />{/if}
</svg>

<style>
  .shield { flex: none; fill: none; stroke: var(--muted); stroke-width: 2; stroke-linejoin: round; }
  .shield.full { fill: var(--primary); stroke: var(--primary); }
  .shield .check { fill: none; stroke: #fff; }
</style>
