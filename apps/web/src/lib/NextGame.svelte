<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { api } from './api';
  import { t } from './i18n.svelte';
  import { nextGameId } from './next-game';

  /**
   * Knöpfe, mit denen es ohne Umweg über die Startseite weitergeht: zur nächsten Partie, in der man dran ist,
   * und (mit `newOpponent`) zu einem neuen Zufallsgegner.
   */
  let { currentId, newOpponent = false }: { currentId: string; newOpponent?: boolean } = $props();

  let next = $state<string | null>(null);
  let busy = $state(false);
  let error = $state('');

  /** Die Liste ist nur Beiwerk: Schlägt der Abruf fehl, fehlt der Knopf. */
  async function load() {
    try {
      next = nextGameId((await api('GET', '/games')).games, currentId);
    } catch {
      next = null;
    }
  }

  async function search() {
    busy = true;
    error = '';
    try {
      const m = await api('POST', '/matchmaking');
      // Ohne Gegner geht es zur Startseite; sie zeigt die laufende Suche.
      await goto(m.matched ? `/game/${m.gameId}` : '/');
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    } finally {
      busy = false;
    }
  }

  onMount(() => {
    void load();
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  });
</script>

{#if next}<a class="button" href={`/game/${next}`}>{t('game.next')}</a>{/if}
{#if newOpponent}<button class="secondary" disabled={busy} onclick={search}>{t('game.newOpponent')}</button>{/if}
{#if error}<p class="error">{error}</p>{/if}
