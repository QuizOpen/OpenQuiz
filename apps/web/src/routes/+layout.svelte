<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { onAppLink } from '#lib/native.ts';
  import UserMenu from '#lib/UserMenu.svelte';
  import LangSwitch from '#lib/LangSwitch.svelte';
  import logo from '#lib/assets/logo.svg';
  import { APP_VERSION, REPOSITORY_URL } from '#lib/version.ts';
  import { rulesPath, t } from '#lib/i18n.svelte.ts';
  import { APP_MODE } from '#lib/api.ts';
  let { children } = $props();

  // Android öffnet Anmeldelinks, Einladungslinks und Benachrichtigungen in der App; hier geht es zur passenden Seite.
  onMount(() => {
    const stop = onAppLink((path) => void goto(path));
    return () => void stop.then((off) => off());
  });
</script>

<main>
  <header class="row between">
    <a class="brand" href="/"><img src={logo} alt="" width="32" height="32" />OpenQuiz</a>
    <div class="row tools"><LangSwitch /><UserMenu /></div>
  </header>
  {@render children()}
  <footer class="muted">
    <nav class="row legal" aria-label={`${t('footer.imprint')} / ${t('footer.privacy')}`}>
      <a href="/impressum">{t('footer.imprint')}</a>
      <a href="/datenschutz">{t('footer.privacy')}</a>
    </nav>
    {#if !APP_MODE}
      <p class="rules"><a href={rulesPath()} data-sveltekit-reload>{t('footer.rules')}</a></p>
    {/if}
    <a class="version" href={REPOSITORY_URL} rel="noopener">OpenQuiz {APP_VERSION}</a>
  </footer>
</main>

<style>
  main { max-width: 640px; margin: 0 auto; padding: 1rem; padding-top: max(1rem, env(safe-area-inset-top)); }
  header { margin-bottom: 1rem; }
  footer { margin-top: 2rem; text-align: center; font-size: 0.75rem; }
  .brand { display: flex; align-items: center; gap: 0.5rem; font-weight: 800; font-size: 1.25rem; text-decoration: none; color: var(--primary); }
  .legal { justify-content: center; gap: 1rem; margin-bottom: 0.25rem; }
  .legal a, .rules a, .version { color: inherit; }
  .rules { margin: 0 0 0.25rem; }
  .tools { gap: 0.25rem; align-items: center; }
  .brand img { display: block; border-radius: 8px; }
</style>
