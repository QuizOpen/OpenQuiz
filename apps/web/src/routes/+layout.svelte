<script lang="ts">
  import '../app.css';
  import UserMenu from '#lib/UserMenu.svelte';
  import LangSwitch from '#lib/LangSwitch.svelte';
  import logo from '#lib/assets/logo.svg';
  let { children } = $props();
</script>

<main>
  <header class="row between">
    <a class="brand" href="/"><img src={logo} alt="" width="32" height="32" />OpenQuiz</a>
    <div class="row tools"><LangSwitch /><UserMenu /></div>
  </header>
  {@render children()}
</main>

<style>
  main { max-width: 640px; margin: 0 auto; padding: 1rem; padding-top: max(1rem, env(safe-area-inset-top)); }
  header { margin-bottom: 1rem; }
  .brand { display: flex; align-items: center; gap: 0.5rem; font-weight: 800; font-size: 1.25rem; text-decoration: none; color: var(--primary); }
  .tools { gap: 0.25rem; align-items: center; }
  .brand img { display: block; border-radius: 8px; }
</style>
