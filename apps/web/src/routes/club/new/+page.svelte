<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { api } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import { i18n, LANGS, t, type Lang } from '#lib/i18n.svelte.ts';

  let name = $state('');
  /** Sprache der Fragen im Club; vorgewählt ist die eigene. */
  let language = $state<Lang>(i18n.lang);
  let ready = $state(false);
  let busy = $state(false);
  let error = $state('');

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : t('common.error'));

  onMount(async () => {
    try {
      await session.ensure();
      ready = true;
    } catch (e) {
      fail(e);
    }
  });

  async function create(e: SubmitEvent) {
    e.preventDefault();
    error = '';
    busy = true;
    try {
      const { clubId } = await api('POST', '/clubs', { body: { name, language } });
      await goto(`/club/${clubId}`, { replace: true });
    } catch (err) {
      fail(err);
      busy = false;
    }
  }
</script>

<div class="card stack">
  <h1>{t('club.create')}</h1>
  {#if !ready}
    {#if !error}<p class="muted">{t('common.loading')}</p>{/if}
  {:else if session.account?.isGuest}
    <p class="muted">{t('club.guestHint')}</p>
    <a class="button" href="/login">{t('home.secureButton')}</a>
  {:else}
    <form class="stack" onsubmit={create}>
      <div>
        <label for="club-name">{t('club.name')}</label>
        <input id="club-name" bind:value={name} maxlength="24" autocomplete="off" required />
      </div>
      <fieldset>
        <legend>{t('club.language')}</legend>
        <div class="row">
          {#each LANGS as l (l.code)}
            <button type="button" aria-pressed={language === l.code} class:secondary={language !== l.code} onclick={() => (language = l.code)}>{l.label}</button>
          {/each}
        </div>
      </fieldset>
      <p class="muted small">{t('club.languageHint')}</p>
      <button disabled={busy}>{t('club.create')}</button>
    </form>
  {/if}
  {#if error}<p class="error">{error}</p>{/if}
  <a class="button secondary" href="/invite">{t('common.cancel')}</a>
</div>

<style>
  fieldset { border: 0; margin: 0; padding: 0; }
  legend { font-weight: 600; padding: 0; margin-bottom: 0.25rem; }
  fieldset button { flex: 1; }
  .small { margin: 0; font-size: 0.875rem; }
</style>
