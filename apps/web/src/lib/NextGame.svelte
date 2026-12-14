<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { api } from './api';
  import { t } from './i18n.svelte';
  import { nextGameId } from './next-game';

  /**
   * Knöpfe, mit denen es ohne Umweg über die Startseite weitergeht: zur nächsten Partie, in der man dran ist,
   * und (mit `newOpponent`) zu einem neuen Zufallsgegner. `compact` ist die Fassung unter einem Ergebnis: Dort ist
   * „Revanche“ der Hauptknopf, neuer Gegner und Startseite sind nur Textlinks.
   */
  let { currentId, newOpponent = false, compact = false }: { currentId: string; newOpponent?: boolean; compact?: boolean } = $props();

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

{#if next}<a class="button" class:secondary={compact} href={`/game/${next}`}>{t('game.next')}</a>{/if}
{#if compact}
  <div class="links">
    {#if newOpponent}<button class="textlink" disabled={busy} onclick={search}>{t('game.newOpponent')}</button>{/if}
    <a class="textlink" href="/">{t('common.home')}</a>
  </div>
{:else if newOpponent}
  <button class="secondary" disabled={busy} onclick={search}>{t('game.newOpponent')}</button>
{/if}
{#if error}<p class="error">{error}</p>{/if}

<style>
  .links { display: flex; justify-content: center; gap: 1.5rem; }
  .textlink { display: flex; align-items: center; min-height: 40px; background: transparent; color: var(--primary); border: 0; padding: 0; font-size: 0.875rem; font-weight: 600; text-decoration: none; }
</style>
