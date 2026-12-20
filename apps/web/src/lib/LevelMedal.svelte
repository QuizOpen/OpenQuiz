<script lang="ts">
  import { avatarOf, unlocksBetween } from '@openquiz/core';
  import { api } from './api';
  import Avatar from './Avatar.svelte';
  import { t } from './i18n.svelte';
  import { session } from './session.svelte';
  import { unlockName, withUnlock } from './unlocks';

  /**
   * Bildschirmfüllende Medaille nach einem Levelaufstieg, mit den neu freigeschalteten Teilen. Ein Tipp schließt
   * sie, danach merkt sich der Server das Level. Nur auf Start- und Ergebnisbildschirm einbinden, nie in einem Zug.
   * `delayMs` lässt zuerst sehen, was darunter steht.
   */
  let { delayMs = 0 }: { delayMs?: number } = $props();

  const up = $derived(session.account?.levelUp ?? null);
  const spec = $derived(session.account ? avatarOf(session.account.id, session.account.avatar) : null);
  const unlocked = $derived(up ? unlocksBetween(up.from, up.to) : []);
  let due = $state(false);
  let dialog = $state<HTMLDialogElement>();

  $effect(() => {
    if (!up) {
      due = false;
      return;
    }
    const timer = setTimeout(() => (due = true), delayMs);
    return () => clearTimeout(timer);
  });

  /** Öffnet den Dialog als modales Fenster, sobald er im DOM steht. */
  function modal(node: HTMLDialogElement) {
    node.showModal();
  }

  /** Sofort ausblenden; schlägt das Merken fehl, kommt die Medaille beim nächsten Laden wieder. */
  async function closed() {
    const account = session.account;
    if (!account?.levelUp) return;
    const level = account.levelUp.to;
    session.account = { ...account, levelUp: null };
    try {
      session.account = (await api('POST', '/me/level-seen', { body: { level } })).account;
    } catch {
      // Siehe oben.
    }
  }
</script>

{#if due && up}
  <dialog bind:this={dialog} use:modal onclose={closed} aria-labelledby="medal-title">
    <button class="stage" onclick={() => dialog?.close()}>
      <svg class="rays" viewBox="0 0 400 400" aria-hidden="true">
        {#each { length: 16 }, i}
          <path d="M200 200L400 182.5V217.5Z" transform="rotate({i * 22.5} 200 200)" />
        {/each}
      </svg>
      <svg class="medal" viewBox="0 0 250 320" aria-hidden="true">
        <path d="M55 0h55l35 130h-50z" fill="#1d6f73" />
        <path d="M195 0h-55l-35 130h50z" fill="#69c3ae" />
        <circle cx="125" cy="205" r="105" fill="#f59e0b" stroke="#92400e" stroke-width="5" />
        <circle cx="125" cy="205" r="84" fill="#fcd34d" stroke="#b45309" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round" />
        <text x="125" y="173" text-anchor="middle" font-size="24" font-weight="800" letter-spacing="3" fill="#78350f">LEVEL</text>
        <text x="125" y="258" text-anchor="middle" font-size="90" font-weight="900" fill="#451a03">{up.to}</text>
      </svg>
      <strong class="late title" id="medal-title">{t('medal.title', { n: up.to })}</strong>
      {#if spec}
        {#each unlocked as u (u.level)}
          <span class="late unlock">
            <Avatar spec={withUnlock(spec, u)} size={54} />
            <span class="text"><span class="small">{t('medal.new')}</span><strong>{unlockName(u)}</strong></span>
          </span>
        {/each}
      {/if}
      <span class="late small">{t('medal.close')}</span>
    </button>
  </dialog>
{/if}

<style>
  dialog { width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: #0d2023; }
  .stage { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: safe center; gap: 0.9rem; width: 100%; height: 100%; padding: 1rem; overflow: hidden auto; background: transparent; color: #fff; border: 0; border-radius: 0; font-weight: 500; }
  .stage > * { position: relative; flex: none; }
  .stage .rays { position: absolute; top: 40%; left: 50%; width: 190vmax; height: 190vmax; margin: -95vmax 0 0 -95vmax; fill: rgb(105 195 174 / 0.14); animation: spin 30s linear infinite; }
  .medal { width: min(15.5rem, 55vw); transform-origin: top center; animation: drop 1.1s cubic-bezier(0.3, 0.7, 0.4, 1) both; }
  .title { font-size: 1.75rem; }
  .unlock { display: flex; align-items: center; gap: 1.4rem; padding: 1rem 1.4rem; background: #16383c; border-radius: 16px; }
  .text { display: flex; flex-direction: column; text-align: left; }
  .small { font-size: 0.85rem; color: #b9ded8; }
  .late { animation: up 0.5s ease-out 0.9s both; }
  @keyframes drop {
    0% { transform: translateY(-520px) rotate(-14deg); }
    60% { transform: translateY(16px) rotate(6deg); }
    80% { transform: translateY(-8px) rotate(-3deg); }
    100% { transform: none; }
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes up { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) {
    .medal, .stage .rays, .late { animation: none; }
  }
</style>
