<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { api } from '$lib/api';
  import { session } from '$lib/session.svelte';

  let error = $state('');

  onMount(async () => {
    const token = page.url.searchParams.get('token');
    if (!token) {
      error = 'Der Link ist unvollständig.';
      return;
    }
    try {
      const res = await api('POST', '/auth/verify-link', { token });
      session.set(res.account, res.sessionToken);
      await goto('/', { replaceState: true });
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
  });
</script>

<div class="card stack">
  {#if error}
    <h1>Anmeldung fehlgeschlagen</h1>
    <p class="error">{error}</p>
    <a class="button" href="/login">Neuen Link anfordern</a>
  {:else}
    <p class="muted">Du wirst angemeldet …</p>
  {/if}
</div>
