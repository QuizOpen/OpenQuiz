<script lang="ts">
  import { api, APP_MODE, DEFAULT_APP_SERVER, serverUrl, setServerUrl } from '#lib/api.ts';
  import { notifications } from '#lib/notifications.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';
  import { getLive, setLive, type LiveState } from '#lib/native.ts';
  import Avatar from '#lib/Avatar.svelte';
  import { flameDays } from '@openquiz/core';
  import { afterNavigate } from '$app/navigation';
  import { reviewTasks } from '#lib/review-tasks.svelte.ts';

  let open = $state(false);
  let editing = $state(false);
  let editingServer = $state(false);
  let serverInput = $state('');
  let nickname = $state('');
  let error = $state('');
  let busy = $state(false);
  let root: HTMLDivElement | undefined = $state();
  /** Dauerhafte Verbindung der App ohne Google-Dienste; `null`, wo es sie nicht gibt. */
  let live = $state<LiveState | null>(null);
  let liveBusy = $state(false);
  /** Bestätigungsdialog zum Einschalten der Sofort-Benachrichtigung. */
  let confirmingLive = $state(false);

  // Beim Laden des Kontos, nach jedem Seitenwechsel und beim Öffnen des Menüs nachsehen.
  $effect(() => {
    void reviewTasks.refresh();
  });
  afterNavigate(() => void reviewTasks.refresh());

  function toggle() {
    open = !open;
    if (open) {
      void reviewTasks.refresh();
      void notifications.init(); // Erst hier: dann steht das Konto fest.
      void getLive().then((state) => (live = state));
    }
    editing = false;
    editingServer = false;
    error = '';
  }

  function close() {
    open = false;
    editing = false;
    editingServer = false;
  }

  function startEditServer() {
    serverInput = serverUrl();
    editingServer = true;
    error = '';
  }

  /** Neuer Server: setServerUrl verwirft die Sitzung des alten, danach neu laden. */
  function saveServer(e: SubmitEvent) {
    e.preventDefault();
    setServerUrl(serverInput);
    location.reload();
  }

  /** Öffnet den Dialog als modales Fenster, sobald er im DOM steht. */
  function modal(node: HTMLDialogElement) {
    node.showModal();
  }

  /** Ausschalten geht direkt, Einschalten erst nach der Bestätigung im Dialog. */
  function liveClicked() {
    if (live?.enabled) void switchLive(false);
    else confirmingLive = true;
  }

  async function switchLive(enabled: boolean) {
    confirmingLive = false;
    liveBusy = true;
    error = '';
    try {
      live = await setLive(enabled);
    } catch (err) {
      error = err instanceof Error ? err.message : t('notify.liveFailed');
    } finally {
      liveBusy = false;
    }
  }

  /** Die Warnung gilt für das Konto, also auf allen Geräten. */
  async function toggleStreakWarning() {
    error = '';
    try {
      session.account = (await api('PATCH', '/me', { body: { streakWarning: !session.account?.streakWarning } })).account;
    } catch (err) {
      error = err instanceof Error ? err.message : t('menu.saveFailed');
    }
  }

  function startEdit() {
    nickname = session.account?.nickname ?? '';
    editing = true;
    error = '';
  }

  async function saveName(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = '';
    try {
      const res = await api('PATCH', '/me', { body: { nickname } });
      session.account = res.account;
      close();
    } catch (err) {
      error = err instanceof Error ? err.message : t('menu.saveFailed');
    } finally {
      busy = false;
    }
  }

  async function logout() {
    await session.logout();
    location.href = '/';
  }

  // Schließen bei Klick außerhalb oder Escape.
  $effect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => root && !root.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey);
    };
  });
</script>

{#if session.account}
  <div class="menu" bind:this={root}>
    <button class="who" aria-haspopup="menu" aria-expanded={open} onclick={toggle}>
      <Avatar id={session.account.id} avatar={session.account.avatar} flame={flameDays(session.account.streakDays)} size={28} />
      <span class="label">
        <span class="name">{session.account.nickname}</span>
        {#if session.account.isGuest}<span class="badge">{t('common.guest')}</span>{/if}
      </span>
      {#if reviewTasks.count && session.can('review_submission')}<span class="dot" title={t('menu.reviewTasks', { n: reviewTasks.count })}></span>{/if}
      <span class="caret" aria-hidden="true">▾</span>
    </button>
    {#if open}
      <div class="panel" role="menu">
        {#if editing}
          <form class="edit" onsubmit={saveName}>
            <label for="menu-nick">{t('menu.nickname')}</label>
            <input id="menu-nick" bind:value={nickname} maxlength="24" autocomplete="nickname" />
            {#if error}<p class="error">{error}</p>{/if}
            <div class="row">
              <button type="submit" disabled={busy}>{t('common.save')}</button>
              <button type="button" class="secondary" onclick={() => (editing = false)}>{t('common.cancel')}</button>
            </div>
          </form>
        {:else if editingServer}
          <form class="edit" onsubmit={saveServer}>
            <label for="menu-server">{t('home.serverAddress')}</label>
            <input id="menu-server" bind:value={serverInput} placeholder={DEFAULT_APP_SERVER} inputmode="url" autocapitalize="none" autocomplete="off" />
            <div class="row">
              <button type="submit">{t('common.save')}</button>
              <button type="button" class="secondary" onclick={() => (editingServer = false)}>{t('common.cancel')}</button>
            </div>
          </form>
        {:else}
          {#if session.can('review_submission')}
            <a role="menuitem" class="item" href="/review" onclick={close}>
              Review{#if reviewTasks.count}<span class="count" aria-label={t('menu.reviewTasks', { n: reviewTasks.count })}>{reviewTasks.count}</span>{/if}
            </a>
          {/if}
          {#if session.can('manage_questions')}
            <a role="menuitem" class="item" href="/admin" onclick={close}>{t('menu.admin')}</a>
          {/if}
          {#if session.can('review_submission')}<hr />{/if}
          <a role="menuitem" class="item" href="/stats" onclick={close}>{t('ps.title')}</a>
          <a role="menuitem" class="item" href="/invite#clubs" onclick={close}>{t('club.yours')}</a>
          <button role="menuitem" class="item" onclick={startEdit}>{t('menu.changeNickname')}</button>
          <a role="menuitem" class="item" href="/avatar" onclick={close}>{t('menu.changeAvatar')}</a>
          {#if notifications.supported && notifications.permission !== 'denied'}
            {#if notifications.enabled}
              <button role="menuitem" class="item" disabled={notifications.busy} onclick={() => notifications.disable()}>{t('notify.disable')}</button>
            {:else}
              {#if notifications.byApp}<p class="muted note">{t('notify.viaApp')}</p>{/if}
              <button role="menuitem" class="item" disabled={notifications.busy} onclick={() => notifications.enable()}>{t('notify.enable')}</button>
            {/if}
          {/if}
          {#if notifications.error}<p class="error note">{notifications.error}</p>{/if}
          <button role="menuitemcheckbox" aria-checked={session.account.streakWarning} class="item switch" onclick={toggleStreakWarning}>
            <span>{t('menu.streakWarning')}</span>
            <span class="state">{session.account.streakWarning ? t('menu.on') : t('menu.off')}</span>
          </button>
          {#if error && !live}<p class="error note">{error}</p>{/if}
          {#if live}
            <button role="menuitem" class="item" disabled={liveBusy} onclick={liveClicked}>{live.enabled ? t('notify.liveOff') : t('notify.liveOn')}</button>
            {#if error}<p class="error note">{error}</p>{/if}
          {/if}
          {#if session.account.isGuest}
            <a role="menuitem" class="item" href="/login" onclick={close}>{t('menu.login')}</a>
          {:else}
            <span class="item muted email">{session.account.email}</span>
            <button role="menuitem" class="item" onclick={logout}>{t('menu.logout')}</button>
          {/if}
          {#if APP_MODE}
            <button role="menuitem" class="item" onclick={startEditServer}>{t('menu.changeServer')}</button>
          {/if}
          <hr />
          <a role="menuitem" class="item danger" href="/delete-account" onclick={close}>{t('menu.deleteAccount')}</a>
        {/if}
      </div>
    {/if}
    {#if confirmingLive}
      <dialog class="confirm" use:modal onclose={() => (confirmingLive = false)} aria-labelledby="live-title">
        <h2 id="live-title">{t('notify.liveTitle')}</h2>
        <p>{t('notify.liveHint')}</p>
        <p class="muted">{t('notify.liveBattery')}</p>
        <div class="row">
          <button onclick={() => switchLive(true)}>{t('notify.liveConfirm')}</button>
          <button class="secondary" onclick={() => (confirmingLive = false)}>{t('common.cancel')}</button>
        </div>
      </dialog>
    {/if}
  </div>
{/if}

<style>
  .menu { position: relative; min-width: 0; }
  .who { display: flex; gap: 0.4rem; align-items: center; background: transparent; color: var(--text); border: 1px solid transparent; padding: 0.4rem 0.6rem; border-radius: 10px; font-weight: 600; max-width: 100%; }
  /* „Gast“ steht unter dem Namen und nimmt ihm so keine Breite. */
  .label { display: grid; grid-template-columns: minmax(0, auto); justify-items: start; min-width: 0; line-height: 1.2; }
  /* Auf schmalen Schirmen kürzt sich der Name, damit die Kopfzeile nicht über den Rand ragt. */
  .name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .label .badge { font-size: 0.65rem; padding: 0 0.4rem; }
  .who :global(.avatar), .who .caret, .who .dot { flex: none; }
  @media (max-width: 339px) { .name, .label .badge { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); } }
  .who:hover, .who[aria-expanded='true'] { border-color: var(--border); background: var(--card); }
  /* In der Kopfzeile ist kein Platz für den Abstand um den Rahmen; er ragt in die Lücke zum Namen. */
  .who :global(.avatar.framed) { margin: 0; }
  .caret { font-size: 0.75rem; color: var(--muted); }
  .dot { width: 0.55rem; height: 0.55rem; border-radius: 50%; background: var(--accent); }
  .count { display: inline-block; margin-left: 0.4rem; min-width: 1.4em; padding: 0 0.4rem; border-radius: 999px; background: var(--button); color: var(--button-text); font-size: 0.8rem; font-weight: 700; text-align: center; }
  .panel { position: absolute; right: 0; top: calc(100% + 0.35rem); z-index: 20; min-width: 14rem; display: grid; padding: 0.35rem; background: var(--card); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 8px 24px rgb(0 0 0 / 0.12); }
  .item { display: block; text-align: left; background: transparent; color: var(--text); border: 0; border-radius: 8px; padding: 0.6rem 0.75rem; font-weight: 500; text-decoration: none; }
  button.item:hover, a.item:hover { background: var(--bg); }
  .switch { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; max-width: 18rem; }
  .state { font-size: 0.85rem; font-weight: 700; color: var(--primary); }
  .danger { color: var(--bad); }
  hr { border: 0; border-top: 1px solid var(--border); margin: 0.25rem 0.5rem; width: auto; }
  .note { margin: 0; padding: 0 0.75rem 0.4rem; font-size: 0.85rem; }
  .email { font-size: 0.85rem; overflow: hidden; text-overflow: ellipsis; }
  .confirm { max-width: min(22rem, calc(100vw - 2rem)); padding: 1rem; background: var(--card); color: var(--text); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 8px 24px rgb(0 0 0 / 0.2); }
  .confirm::backdrop { background: rgb(0 0 0 / 0.4); }
  .confirm h2 { margin: 0 0 0.5rem; font-size: 1.1rem; }
  .confirm p { margin: 0 0 0.75rem; }
  .confirm .row { display: flex; gap: 0.5rem; flex-wrap: wrap; }
  .edit { display: grid; gap: 0.5rem; padding: 0.5rem; }
  .edit .row { display: flex; gap: 0.5rem; }
  .edit button { padding: 0.5rem 0.75rem; }
</style>
