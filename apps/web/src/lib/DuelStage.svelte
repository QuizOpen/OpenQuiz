<script lang="ts">
  import Avatar from './Avatar.svelte';
  import { t } from './i18n.svelte';

  interface Player {
    id: string | null;
    avatar: string | null;
    flame: number;
    nickname: string;
    score: number;
  }

  /** Zu Beginn einer Partie: Beide Avatare springen herein, stehen sich gegenüber und hüpfen abwechselnd aufeinander zu. */
  let { me, opponent, mode }: { me: Player; opponent: Player; mode: string } = $props();
</script>

<div class="card duel" role="group" aria-label={t('game.duel', { me: me.nickname, opponent: opponent.nickname })}>
  <div class="side left">
    <div class="hop"><Avatar id={me.id} avatar={me.avatar} flame={me.flame} size={88} /></div>
    <div class="name">{me.nickname}</div>
    <div class="big">{me.score}</div>
  </div>
  <div class="mid">
    <div class="vs" aria-hidden="true">VS</div>
    {#if mode}<div class="muted mode">{mode}</div>{/if}
  </div>
  <div class="side right">
    <div class="hop"><Avatar id={opponent.id} avatar={opponent.avatar} flame={opponent.flame} size={88} /></div>
    <div class="name">{opponent.nickname}</div>
    <div class="big">{opponent.score}</div>
  </div>
</div>

<style>
  .duel { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 0.5rem; overflow: hidden; padding: 1.25rem 0.75rem; }
  .side { display: grid; justify-items: center; gap: 0.25rem; min-width: 0; }
  .name { font-weight: 600; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .big { font-size: 2rem; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
  .mid { display: grid; justify-items: center; gap: 0.25rem; text-align: center; }
  .vs { font-size: 2rem; font-weight: 900; color: var(--primary); letter-spacing: 0.04em; animation: vs 0.5s cubic-bezier(0.2, 1.6, 0.4, 1) 0.45s both; }
  .mode { font-size: 0.8rem; }
  .left { animation: in-left 0.5s ease-out both; }
  .right { animation: in-right 0.5s ease-out both; }
  .left .hop { animation: hop-left 3.2s ease-in-out 0.7s infinite; }
  .right .hop { animation: hop-right 3.2s ease-in-out 2.3s infinite; }
  @keyframes in-left { from { opacity: 0; transform: translateX(-60%) rotate(-12deg); } to { opacity: 1; transform: none; } }
  @keyframes in-right { from { opacity: 0; transform: translateX(60%) rotate(12deg); } to { opacity: 1; transform: none; } }
  @keyframes vs { from { opacity: 0; transform: scale(0.3) rotate(-15deg); } to { opacity: 1; transform: none; } }
  @keyframes hop-left {
    0%, 30%, 100% { transform: none; }
    10% { transform: translate(14px, -18px) rotate(8deg); }
    20% { transform: translateX(5px); }
  }
  @keyframes hop-right {
    0%, 30%, 100% { transform: none; }
    10% { transform: translate(-14px, -18px) rotate(-8deg); }
    20% { transform: translateX(-5px); }
  }
  @media (prefers-reduced-motion: reduce) {
    .vs, .left, .right, .left .hop, .right .hop { animation: none; }
  }
</style>
