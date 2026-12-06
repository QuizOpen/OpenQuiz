<script lang="ts">
  import { goto } from '$app/navigation';
  import { api } from '$lib/api';
  import { session } from '$lib/session.svelte';

  let email = $state('');
  let code = $state('');
  let step = $state<'email' | 'code'>('email');
  let busy = $state(false);
  let error = $state('');

  async function request(e: Event) {
    e.preventDefault();
    busy = true;
    error = '';
    try {
      // Als Gast eingeloggte Spieler sichern dabei ihr Konto.
      await session.ensure().catch(() => {});
      await api('POST', '/auth/request', { email });
      step = 'code';
    } catch (err) {
      error = err instanceof Error ? err.message : 'Fehler';
    }
    busy = false;
  }

  async function verify(e: Event) {
    e.preventDefault();
    busy = true;
    error = '';
    try {
      const res = await api('POST', '/auth/verify-code', { email, code });
      session.set(res.account, res.sessionToken);
      await goto('/');
    } catch (err) {
      error = err instanceof Error ? err.message : 'Fehler';
    }
    busy = false;
  }
</script>

<div class="card stack">
  <h1>Anmelden</h1>
  {#if step === 'email'}
    <p class="muted">Wir schicken dir einen Link und einen Code per E-Mail. Ein Passwort brauchst du nicht.</p>
    <form class="stack" onsubmit={request}>
      <div>
        <label for="email">E-Mail-Adresse</label>
        <input id="email" type="email" autocomplete="email" required bind:value={email} />
      </div>
      <button disabled={busy}>Link und Code senden</button>
    </form>
  {:else}
    <p>Wir haben eine E-Mail an <strong>{email}</strong> geschickt. Klicke auf den Link darin, oder gib hier den 6-stelligen Code ein.</p>
    <form class="stack" onsubmit={verify}>
      <div>
        <label for="code">Code</label>
        <input id="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]*" maxlength="7" required bind:value={code} />
      </div>
      <button disabled={busy}>Anmelden</button>
      <button type="button" class="secondary" onclick={() => (step = 'email')}>Andere Adresse</button>
    </form>
  {/if}
  {#if error}<p class="error">{error}</p>{/if}
  <a href="/">Zurück</a>
</div>
