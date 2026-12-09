<script lang="ts">
  import { onMount } from 'svelte';
  import { notifications } from '#lib/notifications.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';

  let confirmed = $state(false);
  let busy = $state(false);
  let error = $state('');

  onMount(async () => {
    try {
      await session.ensure();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  });

  async function remove(e: SubmitEvent) {
    e.preventDefault();
    if (!confirmed || busy) return;
    busy = true;
    error = '';
    try {
      // Das Gerät beim Push-Dienst abmelden, solange die Anmeldung noch gilt; der Server löscht seine Seite mit dem Konto.
      if (notifications.enabled) await notifications.disable().catch(() => {});
      await session.deleteAccount();
      location.href = '/';
    } catch (err) {
      error = err instanceof Error ? err.message : t('delete.failed');
      busy = false;
    }
  }
</script>

<div class="card stack">
  <h1>{t('delete.title')}</h1>
  <p>{t('delete.intro')}</p>

  <section>
    <h2>{t('delete.goneTitle')}</h2>
    <ul>
      <li>{t('delete.gone.profile')}</li>
      {#if session.account && !session.account.isGuest}<li>{t('delete.gone.email')}</li>{/if}
      <li>{t('delete.gone.social')}</li>
    </ul>
  </section>

  <section>
    <h2>{t('delete.staysTitle')}</h2>
    <ul>
      <li>{t('delete.stays.games')}</li>
      <li>{t('delete.stays.questions')}</li>
    </ul>
  </section>

  {#if session.account?.isGuest}<p class="muted">{t('delete.guestHint')}</p>{/if}

  <form class="stack" onsubmit={remove}>
    <label class="check">
      <input type="checkbox" bind:checked={confirmed} />
      {t('delete.confirm')}
    </label>
    {#if error}<p class="error">{error}</p>{/if}
    <button class="danger" disabled={!confirmed || busy || !session.account}>{t('delete.button')}</button>
    <a class="button secondary" href="/">{t('common.cancel')}</a>
  </form>
</div>

<style>
  section ul { margin: 0; padding-left: 1.25rem; }
  section li { margin-bottom: 0.25rem; }
  .check { display: flex; gap: 0.6rem; align-items: flex-start; font-weight: 500; }
  .check input { width: auto; margin-top: 0.25rem; }
</style>
