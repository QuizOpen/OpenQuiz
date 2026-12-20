<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type ApiOutput } from './api';
  import ClubRows from './ClubRows.svelte';
  import { t } from './i18n.svelte';

  /** „Deine Clubs“ auf der Startseite: je Club eine Zeile mit dem Stand dieser Woche. Ohne Club fehlt die Karte. */

  /** So viele Zeilen zeigt die Startseite; alle stehen unter „Gegen Freund spielen“. */
  const SHOWN = 3;

  let clubs = $state<ApiOutput<'GET', '/clubs'>['clubs']>([]);

  onMount(async () => {
    try {
      clubs = (await api('GET', '/clubs')).clubs;
    } catch {
      clubs = [];
    }
  });
</script>

{#if clubs.length}
  <section class="card clubs" aria-label={t('club.yours')}>
    <div class="row between">
      <h2 class="card-title">{t('club.yours')}</h2>
      <span class="muted small">{t('club.thisWeekShort')}</span>
    </div>
    <ClubRows clubs={clubs.slice(0, SHOWN)} />
    {#if clubs.length > SHOWN}<a class="all" href="/invite">{t('club.all')}</a>{/if}
  </section>
{/if}

<style>
  .clubs { padding: 0.75rem; }
  h2 { margin: 0 0 0.25rem; }
  .small { font-size: 0.875rem; }
  .all { display: block; text-align: right; font-size: 0.875rem; font-weight: 600; text-decoration: none; padding-top: 0.35rem; }
</style>
