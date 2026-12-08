<script lang="ts">
  import { onMount } from 'svelte';
  import { notifications } from '#lib/notifications.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';

  /** Fragt, ob OpenQuiz Bescheid geben darf, wenn man wieder dran ist. Der Browser fragt erst nach dem Klick. */
  onMount(() => void notifications.init());
</script>

{#if notifications.askable}
  <div class="prompt stack" role="region" aria-label={t('notify.askTitle')}>
    <strong>{t('notify.askTitle')}</strong>
    <p class="muted">{t('notify.askText')}</p>
    <div class="row wrap">
      <button disabled={notifications.busy} onclick={() => notifications.enable()}>{t('notify.askYes')}</button>
      <button class="secondary" onclick={() => notifications.dismiss()}>{t('notify.askNo')}</button>
    </div>
    {#if notifications.error}<p class="error">{notifications.error}</p>{/if}
  </div>
{/if}

<style>
  .prompt { border: 1px solid var(--accent); border-radius: 12px; padding: 0.75rem; gap: 0.5rem; }
  .prompt p { margin: 0; }
</style>
