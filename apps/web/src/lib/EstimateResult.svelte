<script lang="ts">
  import { estimatePosition, type EstimateScale } from '@openquiz/core';
  import type { AnswerOutcome } from './api';
  import Avatar from './Avatar.svelte';
  import { estimateOff, formatEstimate } from './estimate';
  import { i18n, t } from './i18n.svelte';

  type Player = { id: string | null; avatar: string | null; flame: number; nickname: string };

  /**
   * Beide Tipps und der richtige Wert auf dem Regler (docs/fragetypen.md, „Zwischenstand und Ergebnis“). Die Grafik
   * ist für Screenreader ausgeblendet, dieselben Angaben stehen darunter als Liste.
   */
  let { scale, duel, me, opponent }: { scale: EstimateScale; duel: NonNullable<AnswerOutcome['duel']>; me: Player; opponent: Player } = $props();

  const format = (n: number) => formatEstimate(n, scale, i18n.lang);
  const left = (n: number) => `${estimatePosition(scale, n) * 100}%`;
  const target = $derived(duel.target!);

  function verdict(guess: number): string {
    const off = estimateOff(guess, target);
    // Abstände sind Spannen, keine Jahreszahlen: „12 daneben“.
    return off === 0 ? t('estimate.exact') : t('estimate.off', { value: formatEstimate(off, scale, i18n.lang) });
  }
</script>

<div class="result">
  <div class="track-area" aria-hidden="true">
    <div class="track">
      <span class="target" style:left={left(target)}></span>
      {#if duel.mine.estimate !== null}
        <span class="pin mine" style:left={left(duel.mine.estimate)}><Avatar id={me.id} avatar={me.avatar} flame={me.flame} size={28} /></span>
      {/if}
      {#if duel.theirs && duel.theirs.estimate !== null}
        <span class="pin theirs" style:left={left(duel.theirs.estimate)}><Avatar id={opponent.id} avatar={opponent.avatar} flame={opponent.flame} size={28} /></span>
      {/if}
    </div>
    <div class="limits muted"><span>{format(scale.min)}</span><span>{format(scale.max)}</span></div>
  </div>
  <ul>
    <li class="right"><span>{t('estimate.correct')}</span><strong>{format(target)}</strong></li>
    <li>
      <span class="who">{t('estimate.yourGuess')}</span>
      {#if duel.mine.estimate === null}<span class="muted">{t('estimate.noGuess')}</span>
      {:else}<span><strong>{format(duel.mine.estimate)}</strong> <span class="muted off">{verdict(duel.mine.estimate)}</span></span>{/if}
    </li>
    {#if duel.theirs}
      <li>
        <span class="who">{opponent.nickname}</span>
        {#if duel.theirs.estimate === null}<span class="muted">{t('estimate.noGuess')}</span>
        {:else}<span><strong>{format(duel.theirs.estimate)}</strong> <span class="muted off">{verdict(duel.theirs.estimate)}</span></span>{/if}
      </li>
    {/if}
  </ul>
</div>

<style>
  .result { display: grid; gap: 0.5rem; font-variant-numeric: tabular-nums; }
  /* Oben Platz für den eigenen Avatar, unten für den des Gegners, damit sich beide nie verdecken. */
  .track-area { padding: 2.1rem 1rem 0; }
  .track { position: relative; height: 4px; border-radius: 2px; background: var(--border); margin-bottom: 2.1rem; }
  .target { position: absolute; top: -0.6rem; width: 4px; height: calc(1.2rem + 4px); margin-left: -2px; border-radius: 2px; background: var(--ok); }
  .pin { position: absolute; margin-left: -14px; line-height: 0; }
  .pin.mine { bottom: 0.75rem; }
  .pin.theirs { top: 0.75rem; }
  .limits { display: flex; justify-content: space-between; gap: 1rem; font-size: 0.8rem; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.25rem; }
  li { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 0.25rem 0.75rem; padding: 0.35rem 0.6rem; border: 1px solid var(--border); border-radius: 10px; background: var(--card); }
  li.right { background: var(--ok-bg); border-color: var(--ok); }
  .who { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .off { font-size: 0.85rem; white-space: nowrap; }
</style>
