<script lang="ts">
  import '../app.css';
  import { session } from '$lib/session.svelte';
  let { children } = $props();
</script>

<main>
  <header class="row between">
    <a class="brand" href="/">OpenQuiz</a>
    {#if session.account}
      <a class="who" href="/">
        {session.account.nickname}
        {#if session.account.isGuest}<span class="badge">Gast</span>{/if}
      </a>
    {/if}
  </header>
  {@render children()}
</main>

<style>
  main { max-width: 640px; margin: 0 auto; padding: 1rem; padding-top: max(1rem, env(safe-area-inset-top)); }
  header { margin-bottom: 1rem; }
  .brand { font-weight: 800; font-size: 1.25rem; text-decoration: none; color: var(--primary); }
  .who { text-decoration: none; color: var(--text); font-weight: 600; display: flex; gap: .4rem; align-items: center; }
</style>
