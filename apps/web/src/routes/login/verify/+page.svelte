<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { api } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';

  let error = $state('');

  onMount(async () => {
    const token = page.url.searchParams.get('token');
    if (!token) {
      error = t('login.incomplete');
      return;
    }
    try {
      const res = await api('POST', '/auth/verify-link', { body: { token } });
      session.set(res.account, res.sessionToken);
      await goto('/', { replace: true });
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  });
</script>

<div class="card stack">
  {#if error}
    <h1>{t('login.failed')}</h1>
    <p class="error">{error}</p>
    <a class="button" href="/login">{t('login.newLink')}</a>
  {:else}
    <p class="muted">{t('login.signingIn')}</p>
  {/if}
</div>
