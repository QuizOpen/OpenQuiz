<script lang="ts">
  import { APP_MODE } from '#lib/api.ts';
  import { t } from '#lib/i18n.svelte.ts';
  import { shareNative } from '#lib/native.ts';

  /** Vollständiger Einladungslink; `text` steht beim Teilen davor (ohne Angabe: Einladung zur Partie). */
  let { link, text }: { link: string; text?: string } = $props();

  let input = $state<HTMLInputElement>();
  let copied = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Ohne Clipboard-API (etwa über http im Heimnetz): Feld markieren und klassisch kopieren.
      input?.select();
      document.execCommand('copy');
    }
    copied = true;
    clearTimeout(timer);
    timer = setTimeout(() => (copied = false), 2000);
  }

  const canShare = APP_MODE || (typeof navigator !== 'undefined' && 'share' in navigator);

  async function share() {
    const message = text ?? t('game.shareText');
    // In der App ein einziger Text: Android kennt für den Link kein eigenes Feld.
    if (await shareNative(`${message}\n${link}`)) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'OpenQuiz', text: message, url: link });
        return;
      } catch {
        /* abgebrochen: Link wird kopiert */
      }
    }
    await copy();
  }
</script>

<div class="link">
  <input bind:this={input} readonly value={link} aria-label={t('game.inviteLink')} onfocus={(e) => e.currentTarget.select()} />
  <button class="secondary icon" onclick={copy} aria-label={t('game.copyLink')} title={t('game.copyLink')}>
    {#if copied}
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    {:else}
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>
    {/if}
  </button>
</div>
<p class="muted copied" aria-live="polite">{copied ? t('game.linkCopied') : ''}</p>
{#if canShare}
  <button onclick={share}>{t('game.share')}</button>
{/if}

<style>
  .link { display: flex; gap: 0.5rem; align-items: stretch; }
  .link input { flex: 1; min-width: 0; }
  .icon { display: grid; place-items: center; padding: 0 0.85rem; }
  svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .copied { margin: -0.25rem 0 0; min-height: 1.2em; font-size: 0.9rem; }
</style>
