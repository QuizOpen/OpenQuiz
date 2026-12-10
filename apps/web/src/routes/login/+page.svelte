<script lang="ts">
  import { goto } from '$app/navigation';
  import { api } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';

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
      await api('POST', '/auth/request', { body: { email } });
      step = 'code';
    } catch (err) {
      error = err instanceof Error ? err.message : t('common.error');
    }
    busy = false;
  }

  async function verify(e: Event) {
    e.preventDefault();
    busy = true;
    error = '';
    try {
      const res = await api('POST', '/auth/verify-code', { body: { email, code } });
      session.set(res.account, res.sessionToken);
      await goto('/');
    } catch (err) {
      error = err instanceof Error ? err.message : t('common.error');
    }
    busy = false;
  }
</script>

<div class="card stack">
  <h1>{t('login.title')}</h1>
  {#if step === 'email'}
    <p class="muted">{t('login.intro')} {t('login.privacyHint')} <a href="/datenschutz">{t('footer.privacy')}</a></p>
    <form class="stack" onsubmit={request}>
      <div>
        <label for="email">{t('login.email')}</label>
        <input id="email" type="email" autocomplete="email" required bind:value={email} />
      </div>
      <button disabled={busy}>{t('login.send')}</button>
    </form>
  {:else}
    <p>{t('login.sent', { email })}</p>
    <form class="stack" onsubmit={verify}>
      <div>
        <label for="code">{t('login.code')}</label>
        <input id="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]*" maxlength="7" required bind:value={code} />
      </div>
      <button disabled={busy}>{t('login.title')}</button>
      <button type="button" class="secondary" onclick={() => (step = 'email')}>{t('login.otherAddress')}</button>
    </form>
  {/if}
  {#if error}<p class="error">{error}</p>{/if}
  <a class="button secondary" href="/">{t('common.back')}</a>
</div>
