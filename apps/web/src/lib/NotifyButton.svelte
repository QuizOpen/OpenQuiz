<script lang="ts">
  import { onMount } from 'svelte';
  import { notifications } from '#lib/notifications.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';

  onMount(() => void notifications.init());
</script>

{#if notifications.supported && notifications.permission !== 'denied'}
  {#if notifications.enabled}
    <button class="secondary" disabled={notifications.busy} onclick={() => notifications.disable()}>{t('notify.disable')}</button>
    {#if !notifications.push}<p class="muted">{t('notify.tabOnly')}</p>{/if}
  {:else}
    <button class="secondary" disabled={notifications.busy} onclick={() => notifications.enable()}>{t('notify.enable')}</button>
  {/if}
  {#if notifications.error}<p class="error">{notifications.error}</p>{/if}
{/if}
