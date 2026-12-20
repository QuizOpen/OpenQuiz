<script lang="ts">
  import { flameStage, STREAK } from '@openquiz/core';
  import { onMount } from 'svelte';
  import { api, type Account, type Leaderboard } from './api';
  import Flame from './Flame.svelte';
  import Shield from './Shield.svelte';
  import { i18n, t } from './i18n.svelte';

  /** Alles zum eigenen Stand in einer Box: Serie, Level und beide Ränge. Die Box führt zur Statistik. */
  let { account }: { account: Account } = $props();

  type Day = Account['streakWeek'][number];

  const format = (date: string, weekday: 'short' | 'long') =>
    new Intl.DateTimeFormat(i18n.lang, { weekday, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  const dayLabel = (d: Day) => `${format(d.date, 'long')}: ${t(`streak.day.${d.kind}` as const)}`;

  /** Fehlen die Ranglisten (Netz, Fehler), fehlt die Zeile. */
  let boards = $state<{ weekly: Leaderboard; elo: Leaderboard } | null>(null);

  onMount(async () => {
    try {
      const [weekly, elo] = await Promise.all([
        api('GET', '/leaderboards/:kind', { params: { kind: 'weekly' } }),
        api('GET', '/leaderboards/:kind', { params: { kind: 'elo' } }),
      ]);
      boards = { weekly, elo };
    } catch {
      boards = null;
    }
  });
</script>

<section class="card stand" aria-label={t('stand.title')}>
  <div class="row between">
    <h2 class="card-title">{t('stand.title')}</h2>
    <a class="more" href="/stats">{t('stand.stats')}</a>
  </div>

  {#if account.streakDays > 0}
    <div class="row between">
      <div class="row">
        <span class="head-flame stage{flameStage(account.streakDays)}"><Flame size={22} /></span>
        <strong class="days">{t('streak.title', { n: account.streakDays })}</strong>
      </div>
      <span class="shields" role="img" aria-label={t('streak.shields', { n: account.streakShields, max: STREAK.maxShields })}>
        {#each { length: STREAK.maxShields }, i}
          <Shield full={i < account.streakShields} size={20} />
        {/each}
      </span>
    </div>

    <ol class="week">
      {#each account.streakWeek as day (day.date)}
        <li>
          <span class="muted name" aria-hidden="true">{format(day.date, 'short')}</span>
          <span class="dot {day.kind}" role="img" aria-label={dayLabel(day)} title={dayLabel(day)}>
            {#if day.kind === 'played'}<Flame size={16} />{:else if day.kind === 'bridged'}<Shield full size={18} />{/if}
          </span>
        </li>
      {/each}
    </ol>

    {#if !account.playedToday}<p class="hint">{t('streak.openToday')}</p>{/if}
  {/if}

  <div class="row level">
    <strong>{t('home.level', { n: account.level.level })}</strong>
    <div class="bar" role="progressbar" aria-label={t('home.levelProgress')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(account.level.fraction * 100)}>
      <div class="fill" style:width="{account.level.fraction * 100}%"></div>
    </div>
    <span class="muted xp">{account.level.into}/{account.level.span} XP</span>
  </div>

  {#if boards}
    <div class="ranks">
      {@render rank(t('rank.weekly'), boards.weekly, 'weekly')}
      {@render rank(t('rank.eloValue', { elo: account.elo }), boards.elo, 'elo')}
    </div>
  {/if}
</section>

{#snippet rank(label: string, board: Leaderboard, kind: 'weekly' | 'elo')}
  <a href={`/leaderboard?kind=${kind}`}>
    <span class="muted label">{label}</span>
    <span class="value">
      <strong>{board.me?.rank ?? '–'}</strong>
      <span class="muted">/ {board.total}</span>
      <span class="chevron" aria-hidden="true">›</span>
    </span>
  </a>
{/snippet}

<style>
  .stand { position: relative; display: flex; flex-direction: column; gap: 0.55rem; padding: 0.75rem; }
  /* Die ganze Box führt zur Statistik; die beiden Ränge liegen darüber und führen zu ihrer Rangliste. */
  .more::after { content: ''; position: absolute; inset: 0; z-index: 1; border-radius: 20px; }
  h2 { margin: 0; }
  .more { font-size: 0.875rem; font-weight: 600; text-decoration: none; padding: 0.35rem 0; margin: -0.35rem 0; }
  .days { font-size: 1.1rem; }
  .head-flame { line-height: 0; color: #f59e0b; }
  .head-flame.stage2 { color: #dc2626; }
  .head-flame.stage3 { color: #8b5cf6; }
  .head-flame.stage4 { color: #2563eb; }
  .shields { display: flex; gap: 2px; line-height: 0; }
  .week { display: flex; justify-content: space-between; margin: 0; padding: 0; list-style: none; }
  .week li { display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .name { font-size: 0.7rem; }
  .dot { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; border: 1px solid var(--border); line-height: 0; }
  .dot.played { background: #f59e0b; border-color: #f59e0b; color: #451a03; }
  .dot.bridged { background: color-mix(in srgb, var(--primary) 18%, var(--card)); border-color: transparent; }
  .dot.open { border: 2px dashed var(--warn); }
  .dot.future { opacity: 0.5; }
  .hint { margin: 0; padding: 0.4rem 0.65rem; border-radius: 10px; background: #fef3c7; color: #78350f; font-size: 0.875rem; font-weight: 600; }
  .level { gap: 0.6rem; border-top: 1px solid var(--border); padding-top: 0.55rem; }
  .bar { flex: 1; height: 8px; border-radius: 99px; background: var(--border); overflow: hidden; }
  .fill { height: 100%; background: var(--primary); }
  .xp { font-size: 0.8rem; font-variant-numeric: tabular-nums; }
  .ranks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border-top: 1px solid var(--border); padding-top: 0.45rem; }
  .ranks a { position: relative; z-index: 2; display: flex; flex-direction: column; justify-content: center; min-height: 48px; text-decoration: none; color: var(--text); }
  .ranks a:first-child { border-right: 1px solid var(--border); padding-right: 0.75rem; }
  .ranks a:last-child { padding-left: 0.75rem; }
  .label { font-size: 0.8rem; }
  .value { display: flex; align-items: baseline; gap: 0.25rem; font-variant-numeric: tabular-nums; }
  .value strong { font-size: 1.25rem; }
  .chevron { margin-left: auto; font-size: 1.25rem; color: var(--muted); }
</style>
