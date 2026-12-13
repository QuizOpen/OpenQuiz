<script lang="ts">
  import { flameStage, STREAK } from '@openquiz/core';
  import type { Account } from './api';
  import Flame from './Flame.svelte';
  import { i18n, t } from './i18n.svelte';

  /** Die Serie auf der Startseite: Länge, Vorrat an Schutztagen und die laufende Woche. */
  let { account }: { account: Account } = $props();

  type Day = Account['streakWeek'][number];

  const format = (date: string, weekday: 'short' | 'long') =>
    new Intl.DateTimeFormat(i18n.lang, { weekday, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  const dayLabel = (d: Day) => `${format(d.date, 'long')}: ${t(`streak.day.${d.kind}` as const)}`;
  const bridged = $derived(account.streakWeek.filter((d) => d.kind === 'bridged').map((d) => format(d.date, 'long')));
  const bridgedText = $derived(
    bridged.length ? t('streak.bridged', { n: bridged.length, days: new Intl.ListFormat(i18n.lang).format(bridged) }) : '',
  );
</script>

<section class="card stack" aria-label={t('streak.title', { n: account.streakDays })}>
  <div class="row between">
    <div class="row">
      <span class="head-flame stage{flameStage(account.streakDays)}"><Flame size={28} /></span>
      <h2>{t('streak.title', { n: account.streakDays })}</h2>
    </div>
    <span class="shields" role="img" aria-label={t('streak.shields', { n: account.streakShields, max: STREAK.maxShields })}>
      {#each { length: STREAK.maxShields }, i}
        {@render shield(i < account.streakShields)}
      {/each}
    </span>
  </div>

  <ol class="week">
    {#each account.streakWeek as day (day.date)}
      <li>
        <span class="muted name" aria-hidden="true">{format(day.date, 'short')}</span>
        <span class="dot {day.kind}" role="img" aria-label={dayLabel(day)} title={dayLabel(day)}>
          {#if day.kind === 'played'}<Flame size={18} />{:else if day.kind === 'bridged'}{@render shield(true)}{/if}
        </span>
      </li>
    {/each}
  </ol>

  {#if !account.playedToday}<p class="hint">{t('streak.openToday')}</p>{/if}
  <p class="muted note">
    {bridgedText}
    {account.nextShieldIn === null ? t('streak.shieldsFull') : t('streak.nextShield', { n: account.nextShieldIn })}
  </p>
</section>

{#snippet shield(full: boolean)}
  <svg class="shield" class:full width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3l8 3v6c0 4.5 -3.4 8 -8 9c-4.6 -1 -8 -4.5 -8 -9v-6z" />
    {#if full}<path class="check" d="M8.5 12l2.5 2.5l4.5 -5" />{/if}
  </svg>
{/snippet}

<style>
  h2 { margin: 0; }
  .head-flame { line-height: 0; color: #f59e0b; }
  .head-flame.stage2 { color: #dc2626; }
  .head-flame.stage3 { color: #8b5cf6; }
  .head-flame.stage4 { color: #2563eb; }
  .shields { display: flex; gap: 2px; line-height: 0; }
  .shield { fill: none; stroke: var(--muted); stroke-width: 2; stroke-linejoin: round; }
  .shield.full { fill: #4338ca; stroke: #4338ca; }
  .shield .check { fill: none; stroke: #fff; }
  .week { display: flex; justify-content: space-between; margin: 0; padding: 0; list-style: none; }
  .week li { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .name { font-size: 0.75rem; }
  .dot { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--border); line-height: 0; }
  .dot.played { background: #f59e0b; border-color: #f59e0b; color: #451a03; }
  .dot.bridged { background: #e0e7ff; border-color: #e0e7ff; }
  .dot.open { border: 2px dashed var(--warn); }
  .dot.future { opacity: 0.5; }
  .hint { margin: 0; padding: 0.5rem 0.65rem; border-radius: 10px; background: #fef3c7; color: #78350f; font-size: 0.9rem; font-weight: 600; }
  .note { margin: 0; font-size: 0.9rem; }
</style>
