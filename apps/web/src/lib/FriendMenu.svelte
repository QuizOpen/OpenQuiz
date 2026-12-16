<script lang="ts">
  import { tick } from 'svelte';
  import { api, type ApiOutput } from './api';
  import { t } from './i18n.svelte';

  /** Das Menü „⋯“ in der Zeile eines Freundes: in einen eigenen Club einladen oder den Freund entfernen. */
  let { friend, onremove }: { friend: { id: string; nickname: string }; onremove: () => void } = $props();

  type Club = ApiOutput<'GET', '/friends/:accountId/clubs'>['clubs'][number];

  const STATE_LABELS = { invited: 'friends.clubInvited', member: 'friends.clubMember', full: 'friends.clubFull' } as const;

  let open = $state(false);
  /** `null`, solange nicht geladen. */
  let clubs = $state<Club[] | null>(null);
  let busy = $state(false);
  let error = $state('');
  let root: HTMLDivElement | undefined = $state();
  let panel: HTMLDivElement | undefined = $state();

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : t('common.error'));

  /** In der letzten Zeile ragt das Menü sonst unten aus dem Bild. */
  async function reveal() {
    await tick();
    panel?.scrollIntoView({ block: 'nearest' });
  }

  // Bei jedem Öffnen neu holen: Der Freund kann inzwischen beigetreten sein.
  async function load() {
    try {
      clubs = (await api('GET', '/friends/:accountId/clubs', { params: { accountId: friend.id } })).clubs;
    } catch (e) {
      fail(e);
    }
    void reveal();
  }

  function toggle() {
    open = !open;
    error = '';
    if (!open) return;
    void reveal();
    void load();
  }

  async function invite(club: Club) {
    busy = true;
    error = '';
    try {
      await api('POST', '/clubs/:id/invitations', { params: { id: club.id }, body: { accountId: friend.id } });
      clubs = clubs?.map((c) => (c.id === club.id ? { ...c, state: 'invited' as const } : c)) ?? null;
    } catch (e) {
      // Etwa inzwischen voll: Meldung zeigen und den aktuellen Stand holen.
      fail(e);
      await load();
    } finally {
      busy = false;
    }
  }

  function remove() {
    open = false;
    onremove();
  }

  // Schließen bei Klick außerhalb oder Escape.
  $effect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (root && !root.contains(e.target as Node)) open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') open = false;
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey);
    };
  });
</script>

<div class="menu" bind:this={root}>
  <button class="secondary icon" aria-haspopup="menu" aria-expanded={open} onclick={toggle} aria-label={t('friends.menu', { name: friend.nickname })} title={t('friends.menu', { name: friend.nickname })}>
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
  </button>
  {#if open}
    <div class="panel" role="menu" bind:this={panel}>
      {#if clubs === null}
        {#if !error}<p class="note muted">{t('common.loading')}</p>{/if}
      {:else if clubs.length}
        <div role="group" aria-labelledby="clubs-of-{friend.id}">
          <p class="heading muted" id="clubs-of-{friend.id}">{t('friends.inviteToClub')}</p>
          {#each clubs as club (club.id)}
            <button role="menuitem" class="item" disabled={busy || club.state !== 'invitable'} onclick={() => invite(club)}>
              <span class="name">{club.name}</span>
              {#if club.state !== 'invitable'}<span class="state">{t(STATE_LABELS[club.state])}</span>{/if}
            </button>
          {/each}
        </div>
        <hr />
      {/if}
      {#if error}<p class="note error" role="alert">{error}</p>{/if}
      <button role="menuitem" class="item remove" onclick={remove}>{t('friends.removeFriend')}</button>
    </div>
  {/if}
</div>

<style>
  .menu { position: relative; display: flex; align-self: stretch; }
  .icon { display: grid; place-items: center; padding: 0 0.6rem; }
  svg { fill: currentColor; }
  .panel { position: absolute; right: 0; top: calc(100% + 0.35rem); z-index: 20; width: max-content; min-width: 13rem; max-width: min(18rem, calc(100vw - 3rem)); display: grid; grid-template-columns: minmax(0, 1fr); padding: 0.35rem; background: var(--card); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 8px 24px rgb(0 0 0 / 0.12); }
  [role='group'] { display: grid; grid-template-columns: minmax(0, 1fr); }
  .heading { margin: 0; padding: 0.4rem 0.75rem 0.2rem; font-size: 0.75rem; font-weight: 700; }
  .item { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; min-height: 44px; text-align: left; background: transparent; color: var(--text); border: 0; border-radius: 8px; padding: 0.5rem 0.75rem; font-weight: 500; }
  .item:hover:not(:disabled) { background: var(--bg); }
  .item:disabled { opacity: 1; color: var(--muted); }
  .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .state { flex: none; font-size: 0.8rem; }
  .remove { color: var(--bad); }
  hr { border: 0; border-top: 1px solid var(--border); margin: 0.25rem 0.5rem; width: auto; }
  .note { margin: 0; padding: 0.4rem 0.75rem; font-size: 0.85rem; }
</style>
