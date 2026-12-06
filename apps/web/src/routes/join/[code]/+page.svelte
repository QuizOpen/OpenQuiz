<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { api } from '$lib/api';
  import { session } from '$lib/session.svelte';

  let creator = $state<string | null>(null);
  let expired = $state(false);
  let error = $state('');
  let loading = $state(true);
  let joining = $state(false);

  const code = $derived(page.params.code ?? '');

  onMount(async () => {
    try {
      const info = await api('GET', `/invites/${code}`);
      creator = info.creator.nickname;
      expired = info.expired;
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
    loading = false;
  });

  async function join() {
    joining = true;
    error = '';
    try {
      // Ohne Konto wird automatisch ein Gast angelegt: ein Tipp genügt.
      await session.ensure();
      const res = await api('POST', `/invites/${code}/join`);
      await goto(`/game/${res.gameId}`, { replaceState: true });
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
      joining = false;
    }
  }
</script>

<div class="card stack">
  {#if loading}
    <p class="muted">Lade Einladung …</p>
  {:else if creator && !expired}
    <h1>{creator} fordert dich heraus!</h1>
    <p class="muted">6 Runden, 3 Fragen pro Runde. Du brauchst kein Konto, ein Tipp reicht.</p>
    <button onclick={join} disabled={joining}>{joining ? 'Einen Moment …' : 'Herausforderung annehmen'}</button>
  {:else if expired}
    <h1>Einladung abgelaufen</h1>
    <p class="muted">Bitte {creator} um einen neuen Link.</p>
  {:else}
    <h1>Einladung nicht gefunden</h1>
    <p class="muted">Der Link wurde schon benutzt oder zurückgezogen.</p>
  {/if}
  {#if error && creator}<p class="error">{error}</p>{/if}
  <a href="/">Zur Startseite</a>
</div>
