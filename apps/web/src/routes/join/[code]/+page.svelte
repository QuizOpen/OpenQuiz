<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { api } from '#lib/api.ts';
  import Avatar from '#lib/Avatar.svelte';
  import { session } from '#lib/session.svelte.ts';
  import { i18n, languageName, t } from '#lib/i18n.svelte.ts';

  let creator = $state<string | null>(null);
  let creatorAvatar = $state<string | null>(null);
  let creatorFlame = $state(0);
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
      creatorAvatar = info.creator.avatar;
      creatorFlame = info.creator.flame;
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
    <div class="challenger"><Avatar avatar={creatorAvatar} flame={creatorFlame} size={104} /></div>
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
  <a class="button secondary" href="/">{t('common.home')}</a>
</div>

<style>
  .challenger { display: flex; justify-content: center; line-height: 0; padding-top: 0.75rem; animation: challenger-in 0.6s cubic-bezier(0.2, 1.4, 0.4, 1) both; }
  .challenger :global(.avatar) { animation: challenger-hop 3.2s ease-in-out 0.8s infinite; }
  @keyframes challenger-in { from { opacity: 0; transform: scale(0.4) rotate(-12deg); } to { opacity: 1; transform: none; } }
  @keyframes challenger-hop { 0%, 30%, 100% { transform: none; } 10% { transform: translateY(-12px) rotate(-6deg); } 20% { transform: translateY(0) rotate(3deg); } }
  @media (prefers-reduced-motion: reduce) {
    .challenger, .challenger :global(.avatar) { animation: none; }
  }
</style>
