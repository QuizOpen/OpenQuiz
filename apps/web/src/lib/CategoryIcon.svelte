<script lang="ts">
  import { CATEGORY_COLORS, CATEGORY_ICONS } from './categoryIcons';

  /** Icon einer Rubrik im Farbkreis; steht vor dem Namen und ist deshalb für Screenreader stumm. */
  let { id, size = 28 }: { id: string | null | undefined; size?: number } = $props();

  const paths = $derived(id ? CATEGORY_ICONS[id] : undefined);
</script>

{#if id && paths}
  <span class="cat-icon" style:--c={CATEGORY_COLORS[id]} style:width="{size}px" style:height="{size}px" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      {#each paths as d (d)}<path {d} />{/each}
    </svg>
  </span>
{/if}

<style>
  .cat-icon {
    display: inline-flex; flex: none; align-items: center; justify-content: center; vertical-align: middle;
    border-radius: 50%; color: var(--c); background: color-mix(in srgb, var(--c) 16%, transparent);
  }
  .cat-icon svg { width: 60%; height: 60%; }
  @media (prefers-color-scheme: dark) {
    .cat-icon { color: color-mix(in srgb, var(--c) 65%, white); background: color-mix(in srgb, var(--c) 30%, transparent); }
  }
</style>
