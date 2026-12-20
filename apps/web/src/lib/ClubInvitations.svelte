<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { api, type ApiOutput } from './api';
  import Avatar from './Avatar.svelte';
  import { languageName, t } from './i18n.svelte';

  /** Offene Clubeinladungen auf der Startseite. Ohne Einladung fehlt die Karte. */

  type Invitation = ApiOutput<'GET', '/club-invitations'>['invitations'][number];

  let invitations = $state<Invitation[]>([]);
  let busy = $state(false);
  let error = $state('');
  /** Schon abgelehnt: Ein Abruf, der vorher losging, bringt sie sonst zurück. */
  const declined = new Set<string>();

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : t('common.error'));

  async function load() {
    try {
      invitations = (await api('GET', '/club-invitations')).invitations.filter((i) => !declined.has(i.id));
    } catch {
      // Die Startseite meldet Netzfehler schon bei den Partien; der nächste Abruf holt es nach.
    }
  }

  onMount(() => {
    void load();
    const refresh = () => document.visibilityState === 'visible' && void load();
    const timer = setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  });

  async function accept(invitation: Invitation) {
    busy = true;
    error = '';
    try {
      const { clubId } = await api('POST', '/club-invitations/:id/accept', { params: { id: invitation.id } });
      await goto(`/club/${clubId}`);
    } catch (e) {
      fail(e);
      await load();
    } finally {
      busy = false;
    }
  }

  async function decline(invitation: Invitation) {
    if (!confirm(t('clubInvite.confirmDecline', { club: invitation.club.name }))) return;
    busy = true;
    error = '';
    try {
      await api('POST', '/club-invitations/:id/decline', { params: { id: invitation.id } });
      declined.add(invitation.id);
      invitations = invitations.filter((i) => i.id !== invitation.id);
    } catch (e) {
      fail(e);
      await load();
    } finally {
      busy = false;
    }
  }
</script>

{#if invitations.length || error}
  <section class="card" aria-label={t('clubInvite.title')}>
    <h2 class="card-title">{t('clubInvite.title')}</h2>
    <ul>
      {#each invitations as i (i.id)}
        <li>
          <Avatar id={i.inviter.id} avatar={i.inviter.avatar} flame={i.inviter.flame} size={36} />
          <span class="text">
            <strong>{t('clubInvite.text', { name: i.inviter.nickname, club: i.club.name })}</strong>
            <span class="muted sub">{t('club.members', { n: i.club.memberCount })} · {languageName(i.club.language)}</span>
            {#if i.club.full}<span class="muted sub">{t('club.full')}</span>{/if}
            <span class="actions">
              <button disabled={busy || i.club.full} onclick={() => accept(i)}>{t('club.join')}</button>
              <button class="secondary" disabled={busy} onclick={() => decline(i)}>{t('clubInvite.decline')}</button>
            </span>
          </span>
        </li>
      {/each}
    </ul>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
  </section>
{/if}

<style>
  .card { padding: 0.75rem; }
  h2 { margin: 0 0 0.25rem; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: flex-start; gap: 0.6rem; padding: 0.5rem 0; }
  li + li { border-top: 1px solid var(--border); }
  li :global(.avatar) { flex: none; }
  .text { flex: 1; display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
  .text strong { overflow-wrap: anywhere; }
  .sub { font-size: 0.8rem; margin-top: 0.1rem; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.5rem; }
  .actions button { padding: 0.5rem 0.9rem; min-height: 40px; }
  .error { margin: 0.25rem 0 0; }
</style>
