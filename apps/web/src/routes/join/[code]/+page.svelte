<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { api } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import { i18n, languageName, t } from '#lib/i18n.svelte.ts';

  let creator = $state<string | null>(null);
  let expired = $state(false);
  let language = $state<string | null>(null);
  let error = $state('');
  let loading = $state(true);
  let joining = $state(false);

  const code = $derived(page.params.code ?? '');

  onMount(async () => {
    try {
      const info = await api('GET', '/invites/:code', { params: { code } });
      creator = info.creator.nickname;
      expired = info.expired;
      language = info.language ?? null;
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
    loading = false;
  });

  async function join() {
    joining = true;
    error = '';
    try {
      // Ohne Konto wird automatisch ein Gast angelegt: ein Tipp genügt.
      await session.ensure();
      const res = await api('POST', '/invites/:code/join', { params: { code } });
      await goto(`/game/${res.gameId}`, { replace: true });
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
      joining = false;
    }
  }
</script>

<div class="card stack">
  {#if loading}
    <p class="muted">{t('join.loading')}</p>
  {:else if creator && !expired}
    <h1>{t('join.challenge', { name: creator })}</h1>
    <p class="muted">{t('join.rules')}</p>
    {#if language && language !== i18n.lang}<p class="badge">{t('join.otherLanguage', { language: languageName(language) })}</p>{/if}
    <button onclick={join} disabled={joining}>{joining ? t('join.wait') : t('join.accept')}</button>
  {:else if expired}
    <h1>{t('join.expired')}</h1>
    <p class="muted">{t('join.askNew', { name: creator ?? '' })}</p>
  {:else}
    <h1>{t('join.notFound')}</h1>
    <p class="muted">{t('join.notFoundText')}</p>
  {/if}
  {#if error && creator}<p class="error">{error}</p>{/if}
  <a href="/">{t('common.home')}</a>
</div>
