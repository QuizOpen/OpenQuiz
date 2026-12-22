<script lang="ts">
  import { t } from './i18n.svelte';
  import type { SolvedEntry } from './order';

  /** Die richtige Folge einer Reihenfolge-Frage mit den Werten; mit `mine` ist markiert, was am richtigen Platz war. */
  let { entries }: { entries: SolvedEntry[] } = $props();
</script>

<ol>
  {#each entries as e, i (i)}
    {@const right = e.mine === i + 1}
    <li class:ok={e.mine !== null && right} class:bad={e.mine !== null && !right}>
      <span class="place" aria-hidden="true">{i + 1}</span>
      <span class="text">{e.text}{#if e.mine !== null}<span class="sr-only">{` (${t(right ? 'order.placedRight' : 'order.placedWrong', { n: e.mine })})`}</span>{/if}</span>
      {#if e.mine !== null && !right}<span class="mine muted" aria-hidden="true">{t('order.yourPlace', { n: e.mine })}</span>{/if}
      <span class="value">{e.value}</span>
      {#if e.mine !== null}<span class="mark" aria-hidden="true">{right ? '✓' : '✕'}</span>{/if}
    </li>
  {/each}
</ol>

<style>
  ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.35rem; text-align: left; }
  li { display: flex; align-items: center; gap: 0.6rem; padding: 0.45rem 0.7rem; border: 1px solid var(--border); border-radius: 12px; background: var(--card); }
  li.ok { background: var(--ok-bg); border-color: var(--ok); }
  li.bad { background: var(--bad-bg); border-color: var(--bad); }
  .place { flex: none; font-weight: 700; font-variant-numeric: tabular-nums; }
  .text { flex: 1; min-width: 0; overflow-wrap: break-word; hyphens: auto; }
  .mine { flex: none; font-size: 0.8rem; }
  .value { flex: none; font-weight: 700; font-variant-numeric: tabular-nums; }
  .mark { flex: none; width: 1rem; text-align: center; }
</style>
