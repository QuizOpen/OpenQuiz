<script lang="ts">
  import { onMount } from 'svelte';
  import { api, inviteUrl } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import InviteShare from '#lib/InviteShare.svelte';
  import { t } from '#lib/i18n.svelte.ts';

  let link = $state('');
  let error = $state('');

  onMount(async () => {
    try {
      await session.ensure();
      // Legt den persönlichen Link beim ersten Mal an; die Sprache der Fragen folgt der eigenen.
      link = inviteUrl((await api('POST', '/invite-link')).inviteCode);
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  });
</script>

<div class="card stack">
  <h1>{t('game.shareInvite')}</h1>
  <p class="muted">{t('invite.text')}</p>
  {#if link}
    <InviteShare {link} />
  {:else if !error}
    <p class="muted">{t('common.loading')}</p>
  {/if}
  {#if error}<p class="error">{error}</p>{/if}
  <a href="/">{t('common.home')}</a>
</div>
