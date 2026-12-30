<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { onAppLink } from '#lib/native.ts';
  import UserMenu from '#lib/UserMenu.svelte';
  import LangSwitch from '#lib/LangSwitch.svelte';
  import { APP_VERSION, REPOSITORY_URL } from '#lib/version.ts';
  import { rulesPath, t } from '#lib/i18n.svelte.ts';
  import { APP_MODE, DEFAULT_APP_SERVER, serverUrl } from '#lib/api.ts';
  import { offersPlayApp, PLAY_URL } from '#lib/play-store.ts';
  import PlayIcon from '#lib/PlayIcon.svelte';
  let { children } = $props();
  // Nicht in der App selbst: Wer sie nutzt, hat sie schon, und die F-Droid-Fassung wirbt nicht für Google Play.
  const playLink = !APP_MODE && (import.meta.env.DEV || offersPlayApp(location.hostname, DEFAULT_APP_SERVER));

  // Android öffnet Anmeldelinks, Einladungslinks und Benachrichtigungen in der App; hier geht es zur passenden Seite.
  onMount(() => {
    const stop = onAppLink((path) => void goto(path));
    return () => void stop.then((off) => off());
  });
</script>

<main>
  <header class="row between">
    <a class="brand" href="/">
      <picture><source media="(prefers-color-scheme: dark)" srcset="/logo-dark.svg" /><img src="/logo-light.svg" alt="" width="44" height="44" /></picture>
      <span class="word"><strong>OpenQuiz</strong><span>{t('header.tagline')}</span></span>
    </a>
    <div class="row tools"><LangSwitch /><UserMenu /></div>
  </header>
  {@render children()}
  <footer class="muted">
    {#if playLink}
      <p class="android"><a href={PLAY_URL} rel="noopener"><PlayIcon />{t('footer.android')}</a></p>
    {/if}
    <nav class="row legal" aria-label={`${t('footer.imprint')} / ${t('footer.privacy')}`}>
      <a href="/impressum">{t('footer.imprint')}</a>
      <a href="/datenschutz">{t('footer.privacy')}</a>
    </nav>
    <!-- Die Spielregeln liefert der Server, sie stecken nicht in der App: Dort führt die volle Adresse in den Browser. -->
    <p class="rules"><a href={`${serverUrl()}${rulesPath()}`} data-sveltekit-reload>{t('footer.rules')}</a></p>
    <a class="version" href={REPOSITORY_URL} rel="noopener">OpenQuiz {APP_VERSION}</a>
  </footer>
</main>

<style>
  main { max-width: 640px; margin: 0 auto; padding: 1rem; padding-top: max(1rem, env(safe-area-inset-top)); }
  header { margin-bottom: 1rem; }
  footer { margin-top: 2rem; text-align: center; font-size: 0.75rem; }
  .brand { flex: none; display: flex; align-items: center; gap: 0.6rem; text-decoration: none; color: var(--text); }
  .word { display: grid; line-height: 1.15; }
  .word strong { font-size: 1.2rem; font-weight: 600; letter-spacing: 0.03em; }
  .word span { font-size: 0.6rem; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; color: var(--primary); white-space: nowrap; }
  .legal { justify-content: center; gap: 1rem; margin-bottom: 0.25rem; }
  .legal a, .rules a, .android a, .version { color: inherit; }
  .android { margin: 0 0 0.5rem; }
  .android a { display: inline-flex; align-items: center; gap: 0.4rem; min-height: 32px; }
  .rules { margin: 0 0 0.25rem; }
  .tools { gap: 0.25rem; align-items: center; min-width: 0; }
  .brand img { display: block; }
  /* Im Dunkeln sitzt das Zeichen wie ein App-Icon auf einer eigenen Kachel. */
  @media (prefers-color-scheme: dark) {
    .brand img { width: 42px; height: 42px; padding: 3px; border: 1px solid var(--border); border-radius: 12px; background: #0b1012; }
  }
</style>
