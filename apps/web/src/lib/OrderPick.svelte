<script lang="ts">
  import { t } from './i18n.svelte';
  import { togglePick } from './order';

  interface Props {
    answers: readonly string[];
    busy: boolean;
    onsubmit: (order: number[]) => void;
  }
  /**
   * Sortieren durch Antippen, ohne Ziehen; der letzte Eintrag schickt die Antwort ab. Je Frage neu erzeugen (`{#key}`),
   * damit nichts Gewähltes stehen bleibt.
   */
  let { answers, busy, onsubmit }: Props = $props();

  let picked = $state<number[]>([]);
  const complete = $derived(picked.length === answers.length);

  function pick(position: number) {
    if (busy) return;
    picked = togglePick(picked, position);
    if (complete) onsubmit(picked);
  }
</script>

<p class="muted hint">{t('order.hint')}</p>
<ul>
  {#each answers as text, i (i)}
    {@const place = picked.indexOf(i) + 1}
    <li>
      <button class="entry" class:picked={place > 0} aria-pressed={place > 0} aria-disabled={busy} onclick={() => pick(i)}
        ><span class="node" aria-hidden="true">{place || ''}</span><span class="text">{text}{#if place}<span class="sr-only">{` (${t('order.place', { n: place })})`}</span>{/if}</span></button>
    </li>
  {/each}
</ul>
<!-- Vollständig und nicht unterwegs: Das Senden ist gescheitert. -->
{#if complete && !busy}<button onclick={() => onsubmit(picked)}>{t('order.done')}</button>{/if}

<style>
  .hint { margin: 0; text-align: center; font-size: 0.85rem; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
  li { display: grid; }
  .entry { display: flex; align-items: center; gap: 0.9rem; min-height: 3.6rem; padding: 0.55rem 0.8rem; font-weight: 500; text-align: left; background: var(--card); color: var(--text); border-color: var(--border); }
  .entry.picked { border-color: var(--primary); }
  .entry:active:not([aria-disabled='true']) { transform: scale(0.98); }
  .node { flex: none; display: grid; place-items: center; width: 2.1rem; height: 2.1rem; border-radius: 50%; border: 1.5px dashed color-mix(in srgb, var(--primary) 45%, transparent); font-size: 0.95rem; font-weight: 700; color: var(--card); }
  .picked .node { border-style: solid; border-color: var(--primary); background: var(--primary); }
  .text { flex: 1; min-width: 0; overflow-wrap: break-word; hyphens: auto; }
  /* Niedrige Handys: Alle vier Einträge sollen ohne Scrollen erreichbar sein. */
  @media (max-height: 700px) {
    .hint { display: none; }
    ul { gap: 0.4rem; }
    .entry { min-height: 2.9rem; padding-top: 0.3rem; padding-bottom: 0.3rem; }
  }
</style>
