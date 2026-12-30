<script lang="ts">
  import { onMount } from 'svelte';
  import { APP_MODE, DEFAULT_APP_SERVER } from '#lib/api.ts';
  import { nativeAppInstalled } from '#lib/app-handover.ts';
  import { isAndroidPlayer, offersPlayApp, PLAY_URL } from '#lib/play-store.ts';
  import PlayIcon from '#lib/PlayIcon.svelte';
  import { t } from '#lib/i18n.svelte.ts';

  /** `guest`: ein Gast mit Partien, der sie ohne gesichertes Konto nicht in die App mitnehmen könnte. */
  let { guest }: { guest: boolean } = $props();

  const CLOSED_KEY = 'oq_play_hint_closed';
  let visible = $state(false);

  function closed(): boolean {
    try {
      return localStorage.getItem(CLOSED_KEY) !== null;
    } catch {
      return false;
    }
  }

  function close() {
    visible = false;
    try {
      localStorage.setItem(CLOSED_KEY, '1');
    } catch {
      // Ohne Speicher bleibt er nur bis zum nächsten Laden weg.
    }
  }

  onMount(async () => {
    // In der Entwicklung auch ohne den richtigen Rechnernamen, damit man den Hinweis ansehen kann.
    const offered = !APP_MODE && (import.meta.env.DEV || offersPlayApp(location.hostname, DEFAULT_APP_SERVER));
    if (!offered || !isAndroidPlayer(navigator.userAgent) || closed()) return;
    // Nur Chrome kann sagen, ob die App schon da ist; sonst bleibt es beim Wegklicken.
    visible = (await nativeAppInstalled(navigator)) !== true;
  });
</script>

{#if visible}
  <div class="hint" role="region" aria-label={t('play.title')}>
    <span class="icon"><PlayIcon /></span>
    <div class="text">
      <strong>{t('play.title')}</strong>
      <a href={PLAY_URL} rel="noopener">{t('play.link')}</a>
      {#if guest}<span class="muted">{t('play.guest')} <a href="/login">{t('play.guestLink')}</a></span>{/if}
    </div>
    <button class="close" aria-label={t('play.close')} onclick={close}>×</button>
  </div>
{/if}

<style>
  .hint { display: flex; align-items: flex-start; gap: 0.75rem; border: 1px solid var(--accent); border-radius: 12px; padding: 0.75rem; }
  .icon { font-size: 1.6rem; line-height: 0; margin-top: 0.2rem; }
  .text { flex: 1; display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; font-size: 0.875rem; }
  .close { flex: none; width: 44px; height: 44px; padding: 0; font-size: 1.4rem; line-height: 1; background: none; color: var(--muted); }
</style>
