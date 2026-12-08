<script lang="ts">
  import { LANGS, i18n, t, type Lang } from '#lib/i18n.svelte.ts';
  import flagDe from '#lib/assets/flag-de.svg';
  import flagGb from '#lib/assets/flag-gb.svg';

  const FLAGS: Record<Lang, string> = { de: flagDe, en: flagGb };

  let open = $state(false);
  let root: HTMLDivElement | undefined = $state();

  function pick(lang: Lang) {
    i18n.set(lang);
    open = false;
  }

  // Schließen bei Klick außerhalb oder Escape.
  $effect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => root && !root.contains(e.target as Node) && (open = false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (open = false);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey);
    };
  });
</script>

<div class="lang" bind:this={root}>
  <button
    class="current"
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label={t('lang.switch')}
    title={t('lang.switch')}
    onclick={() => (open = !open)}>
    <img src={FLAGS[i18n.lang]} alt={LANGS.find((l) => l.code === i18n.lang)?.label} width="24" height="16" />
  </button>
  {#if open}
    <div class="panel" role="menu">
      {#each LANGS as l (l.code)}
        <button role="menuitemradio" aria-checked={i18n.lang === l.code} class="item" lang={l.code} onclick={() => pick(l.code)}>
          <img src={FLAGS[l.code]} alt="" width="24" height="16" />
          {l.label}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .lang { position: relative; }
  .current { display: flex; align-items: center; background: transparent; border: 1px solid transparent; padding: 0.45rem 0.5rem; border-radius: 10px; }
  .current:hover, .current[aria-expanded='true'] { border-color: var(--border); background: var(--card); }
  img { display: block; border-radius: 3px; box-shadow: 0 0 0 1px rgb(0 0 0 / 0.12); object-fit: cover; }
  .panel { position: absolute; right: 0; top: calc(100% + 0.35rem); z-index: 20; min-width: 10rem; display: grid; padding: 0.35rem; background: var(--card); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 8px 24px rgb(0 0 0 / 0.12); }
  .item { display: flex; gap: 0.6rem; align-items: center; text-align: left; background: transparent; color: var(--text); border: 0; border-radius: 8px; padding: 0.6rem 0.75rem; font-weight: 500; }
  .item:hover { background: var(--bg); }
  .item[aria-checked='true'] { font-weight: 700; }
</style>
