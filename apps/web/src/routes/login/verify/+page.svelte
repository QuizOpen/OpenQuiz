<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { api } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';

  const token = page.url.searchParams.get('token');
  let error = $state(token ? '' : t('login.incomplete'));
  let busy = $state(false);

  // Der Link wird erst nach einem Tipp eingelöst. Programme, die Links in E-Mails vorab laden
  // (Virenscanner, Vorschau), führen die Seite zwar aus, tippen aber nicht und verbrennen den Link so nicht.
  async function confirm() {
    if (!token || busy) return;
    busy = true;
    error = '';
    try {
      const res = await api('POST', '/auth/verify-link', { body: { token } });
      session.set(res.account, res.sessionToken);
      await goto('/', { replace: true });
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
      busy = false;
    }
  }
</script>

<div class="card stack">
  {#if error}
    <h1>{t('login.failed')}</h1>
    <p class="error">{error}</p>
    <a class="button" href="/login">{t('login.newLink')}</a>
  {:else}
    <h1>{t('login.title')}</h1>
    <p class="muted">{busy ? t('login.signingIn') : t('login.confirmHint')}</p>
    <button disabled={busy} onclick={confirm}>{t('login.confirm')}</button>
  {/if}
</div>
