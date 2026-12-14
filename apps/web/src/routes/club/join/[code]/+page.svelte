<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { api, type ApiOutput } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import { languageName, t } from '#lib/i18n.svelte.ts';

  let invite = $state<ApiOutput<'GET', '/club-invites/:code'> | null>(null);
  let error = $state('');
  let loading = $state(true);
  let joining = $state(false);

  const code = $derived(page.params.code ?? '');
  const fail = (e: unknown) => (error = e instanceof Error ? e.message : t('common.error'));

  onMount(async () => {
    try {
      const info = await api('GET', '/club-invites/:code', { params: { code } });
      // Wer schon Mitglied ist, landet gleich im Club.
      if (info.clubId) return void (await goto(`/club/${info.clubId}`, { replace: true }));
      invite = info;
    } catch (e) {
      fail(e);
    }
    loading = false;
  });

  async function join() {
    joining = true;
    error = '';
    try {
      // Ohne Konto wird automatisch ein Gast angelegt: ein Tipp genügt.
      await session.ensure();
      const { clubId } = await api('POST', '/club-invites/:code/join', { params: { code } });
      await goto(`/club/${clubId}`, { replace: true });
    } catch (e) {
      fail(e);
      joining = false;
    }
  }
</script>

<div class="card stack">
  {#if loading}
    <p class="muted">{t('join.loading')}</p>
  {:else if invite}
    <span class="group" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="56" height="56"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" /><circle cx="17.5" cy="9.5" r="2.5" /><path d="M17 14.5c2.7.2 4.5 2.2 4.5 4.5" /></svg>
    </span>
    <h1>{t('club.joinTitle', { name: invite.name })}</h1>
    <p class="muted">{t('club.members', { n: invite.memberCount })} · {t('club.questionsIn', { language: languageName(invite.language) })}</p>
    {#if invite.full}
      <p class="error">{t('club.full')}</p>
    {:else}
      {#if !session.account}<p class="muted">{t('club.noAccountNeeded')}</p>{/if}
      <button onclick={join} disabled={joining}>{joining ? t('join.wait') : t('club.join')}</button>
    {/if}
  {:else}
    <h1>{t('club.linkInvalid')}</h1>
    <p class="muted">{t('club.linkInvalidText')}</p>
  {/if}
  {#if error && invite}<p class="error">{error}</p>{/if}
  <a class="button secondary" href="/">{t('common.home')}</a>
</div>

<style>
  .group { align-self: center; display: grid; place-items: center; width: 104px; height: 104px; border-radius: 50%; background: var(--bg); color: var(--primary); line-height: 0; }
  .group svg { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  h1 { overflow-wrap: anywhere; }
</style>
