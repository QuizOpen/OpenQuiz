<script lang="ts">
  import { onMount } from 'svelte';
  import { notifications } from '#lib/notifications.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';

  onMount(() => void notifications.init());
</script>

<!-- Nur zum Einschalten; ausschalten geht im Benutzermenü. -->
{#if notifications.supported && notifications.permission !== 'denied' && !notifications.enabled && !notifications.byApp}
  <button class="secondary" disabled={notifications.busy} onclick={() => notifications.enable()}>{t('notify.enable')}</button>
  {#if notifications.error}<p class="error">{notifications.error}</p>{/if}
{/if}
