<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { api, type ApiOutput } from '#lib/api.ts';
  import Avatar from '#lib/Avatar.svelte';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';

  type Club = ApiOutput<'GET', '/clubs/:id'>;
  type Member = Club['members'][number];

  const id = $derived(page.params.id ?? '');

  let club = $state<Club | null>(null);
  let name = $state('');
  let error = $state('');
  /** Kurze Bestätigung nach dem Speichern oder Erneuern. */
  let done = $state<'saved' | 'renewed' | null>(null);

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : t('common.error'));

  async function load() {
    const loaded = await api('GET', '/clubs/:id', { params: { id } });
    // Die Seite ist nur für den Gründer.
    if (!loaded.isFounder) return goto(`/club/${id}`, { replace: true });
    club = loaded;
  }

  onMount(async () => {
    try {
      await session.ensure();
      await load();
      name = club?.name ?? '';
    } catch (e) {
      fail(e);
    }
  });

  async function run(action: () => Promise<unknown>) {
    error = '';
    done = null;
    try {
      await action();
    } catch (e) {
      fail(e);
    }
  }

  function save(e: SubmitEvent) {
    e.preventDefault();
    void run(async () => {
      await api('PATCH', '/clubs/:id', { params: { id }, body: { name } });
      await load();
      name = club?.name ?? name;
      done = 'saved';
    });
  }

  function renew() {
    if (!confirm(t('club.confirmRenew'))) return;
    void run(async () => {
      await api('POST', '/clubs/:id/link', { params: { id } });
      done = 'renewed';
    });
  }

  function remove(member: Member) {
    if (!confirm(t('club.confirmRemove', { name: member.nickname }))) return;
    void run(async () => {
      await api('DELETE', '/clubs/:id/members/:accountId', { params: { id, accountId: member.id } });
      await load();
    });
  }

  function dissolve() {
    if (!club || !confirm(t('club.confirmDissolve', { name: club.name }))) return;
    void run(async () => {
      await api('DELETE', '/clubs/:id', { params: { id } });
      await goto('/invite', { replace: true });
    });
  }
</script>

<div class="stack">
  {#if !club}
    {#if error}<p class="error">{error}</p><a class="button secondary" href="/">{t('common.home')}</a>{:else}<p class="muted">{t('common.loading')}</p>{/if}
  {:else}
    <div class="row between">
      <h1>{t('club.manageTitle', { name: club.name })}</h1>
      <a class="back" href={`/club/${club.id}`}>{t('common.back')}</a>
    </div>
    {#if error}<p class="error">{error}</p>{/if}

    <form class="card stack" onsubmit={save}>
      <div>
        <label for="club-name">{t('club.name')}</label>
        <input id="club-name" bind:value={name} maxlength="24" autocomplete="off" />
      </div>
      <button class="secondary">{t('common.save')}</button>
      {#if done === 'saved'}<p class="muted small" role="status">{t('club.saved')}</p>{/if}
    </form>

    <div class="card stack">
      <h2>{t('club.link')}</h2>
      <p class="muted small">{t('club.renewText')}</p>
      <button class="secondary" onclick={renew}>{t('club.renew')}</button>
      {#if done === 'renewed'}<p class="muted small" role="status">{t('club.renewed')}</p>{/if}
    </div>

    {#if club.members.length > 1}
      <div class="card stack">
        <h2>{t('club.memberList')}</h2>
        <ul>
          {#each club.members.filter((m) => !m.isMe) as m (m.id)}
            <li class="row">
              <Avatar id={m.id} avatar={m.avatar} flame={m.flame} size={36} />
              <strong>{m.nickname}</strong>
              <button class="danger" aria-label={t('club.removeMember', { name: m.nickname })} onclick={() => remove(m)}>{t('club.remove')}</button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    <button class="danger" onclick={dissolve}>{t('club.dissolve')}</button>
  {/if}
</div>

<style>
  h1 { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  h2 { margin: 0; }
  .back { flex: none; display: flex; align-items: center; min-height: 44px; }
  .small { margin: 0; font-size: 0.875rem; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  li strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  li button { flex: none; padding: 0.5rem 0.75rem; }
</style>
