<script lang="ts">
  import { ELO_CONFIG, MASTERY_XP, XP } from '@openquiz/core';
  import { onMount } from 'svelte';
  import { api, type Leaderboard } from '#lib/api.ts';
  import Avatar from '#lib/Avatar.svelte';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/i18n.svelte.ts';

  type Kind = Leaderboard['kind'];
  const ALL_TABS: { kind: Kind; label: () => string; unit: () => string }[] = [
    { kind: 'weekly', label: () => t('lb.weekly'), unit: () => 'XP' },
    { kind: 'elo', label: () => t('lb.elo'), unit: () => 'Elo' },
    { kind: 'authors', label: () => t('lb.authors'), unit: () => t('lb.contributions') },
  ];
  /** Die Autoren-Liste ist ausgeblendet, solange es für sie noch zu wenig Inhalt gibt. */
  const TABS = ALL_TABS.filter((tab) => tab.kind !== 'authors');

  const fromUrl = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('kind');
  let kind = $state<Kind>(TABS.some((tab) => tab.kind === fromUrl) ? (fromUrl as Kind) : 'weekly');
  let board = $state<Leaderboard | null>(null);
  let error = $state('');
  let loading = $state(true);

  const unit = $derived(TABS.find((tab) => tab.kind === kind)!.unit());

  /** So viele Plätze der Spitze stehen immer oben. */
  const TOP = 5;

  /**
   * Die Spitze, darunter die eigene Umgebung (fünf davor, fünf dahinter), soweit sie nicht schon oben steht.
   * Überschneiden sich beide, ist es eine durchgehende Liste, sonst stehen zwei mit Abstand.
   */
  const lists = $derived.by(() => {
    const top = board?.entries.slice(0, TOP) ?? [];
    const around = board?.around ?? [];
    const rest = around.filter((a) => !top.some((e) => e.accountId === a.accountId));
    if (rest.length < around.length) return [[...top, ...rest]];
    return rest.length ? [top, rest] : [top];
  });

  async function load() {
    loading = true;
    // Kommt die Antwort erst, wenn schon ein anderer Reiter gewählt ist, gehört sie nicht mehr auf die Seite.
    const wanted = kind;
    try {
      const result = await api('GET', '/leaderboards/:kind', { params: { kind: wanted } });
      if (wanted !== kind) return;
      board = result;
      error = '';
    } catch (e) {
      if (wanted !== kind) return;
      error = e instanceof Error ? e.message : t('common.error');
    }
    loading = false;
  }

  onMount(async () => {
    await session.ensure().catch(() => {});
    await load();
  });

  function pick(k: Kind) {
    kind = k;
    void load();
  }

  /** Warum man in Wochen- oder Gesamtrangliste (noch) keinen Platz hat. */
  const gamesLeft = $derived(Math.max(0, (board?.minGames ?? 3) - (session.account?.gamesPlayed ?? 0)));

  const about = $derived(
    kind === 'weekly' ? `${t('lb.aboutWeekly')} ${t('lb.resetWeekly')}` : kind === 'elo' ? t('lb.aboutElo') : t('lb.resetAuthors'),
  );

  /** Die Werte kommen aus core, damit die Erklärung nicht von den Regeln abweicht. */
  const xpRows = $derived([
    [t('lb.xpWin'), `${XP.win} XP`],
    [t('lb.xpDraw'), `${XP.draw} XP`],
    [t('lb.xpLoss'), `${XP.loss} XP`],
    [t('lb.xpForfeit'), `${XP.forfeitWin} XP`],
    [t('lb.xpStreak'), t('lb.xpStreakValue', { n: XP.streakBonusPerDay, max: XP.streakBonusPerDay * XP.streakBonusMaxDays })],
    [t('lb.xpQuestion'), `${XP.contributionAccepted} XP`],
    [t('lb.xpCorrection'), `${XP.correctionAccepted} XP`],
    [t('lb.xpMastery'), `${MASTERY_XP.join(' / ')} XP`],
  ]);
</script>

<div class="stack">
  <h1>{t('lb.title')}</h1>
  <div class="row wrap" role="tablist">
    {#each TABS as tab (tab.kind)}
      <button role="tab" aria-selected={kind === tab.kind} class:secondary={kind !== tab.kind} onclick={() => pick(tab.kind)}>{tab.label()}</button>
    {/each}
  </div>
  {#if error}<p class="error">{error}</p>{/if}
  {#if loading}<p class="muted">{t('common.loading')}</p>
  {:else if board}
    {#if kind !== 'authors' && session.account && !board.me}
      <p class="card muted unranked">
        {#if gamesLeft > 0}{t('rank.gamesLeft', { n: gamesLeft })}
        {:else if kind === 'weekly'}{t('rank.noXpThisWeek')}
        {:else}{t('rank.soon')}{/if}
      </p>
    {/if}
    {#each lists as list, i (i)}
      <ol class="list" class:around={i > 0}>
        {#each list as e (e.accountId)}
          {@render row(e)}
        {:else}
          <li class="muted">{t('lb.empty')}</li>
        {/each}
      </ol>
    {/each}
  {/if}
  <p class="muted about">{about}</p>
  {#if kind === 'weekly'}
    <details class="card">
      <summary>{t('lb.xpTitle')}</summary>
      <ul class="xp">
        {#each xpRows as [activity, value] (activity)}
          <li class="row between"><span>{activity}</span><strong class="val">{value}</strong></li>
        {/each}
      </ul>
      <p class="muted note">{t('lb.xpNone')}</p>
    </details>
  {:else if kind === 'elo'}
    <details class="card">
      <summary>{t('lb.eloTitle')}</summary>
      <ul class="elo">
        <li>{t('lb.eloStart', { n: ELO_CONFIG.startRating })}</li>
        <li>{t('lb.eloAll')}</li>
        <li>{t('lb.eloResult')}</li>
        <li>{t('lb.eloStrength')}</li>
        <li>{t('lb.eloExample', { n: ELO_CONFIG.kFactor / 2 })}</li>
      </ul>
    </details>
  {/if}
  <a class="button secondary" href="/">{t('common.back')}</a>
</div>

{#snippet row(e: Leaderboard['entries'][number])}
  <li class="card row between" class:me={e.isMe}>
    <span class="row who"><span class="rank">{e.rank}</span><Avatar id={e.accountId} avatar={e.avatar} flame={e.flame} size={36} /><strong class="nick">{e.nickname}</strong>{#if e.isMe}<span class="muted">({t('common.you')})</span>{:else if e.isGuest}<span class="badge">{t('common.guest')}</span>{/if}</span>
    <span class="val">{e.value} {unit}</span>
  </li>
{/snippet}

<style>
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .me { border-color: var(--primary); }
  .around { margin-top: 0.75rem; }
  .rank { display: inline-block; min-width: 2rem; font-weight: 800; color: var(--muted); font-variant-numeric: tabular-nums; }
  .who { min-width: 0; }
  .nick { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .val { font-weight: 700; flex: none; font-variant-numeric: tabular-nums; }
  summary { cursor: pointer; font-weight: 600; }
  .xp { list-style: none; margin: .75rem 0; padding: 0; display: grid; gap: .5rem; }
  .xp li { gap: 1rem; }
  .note { margin: 0; }
  .about { margin: .75rem 0 0; }
  .elo { margin: .75rem 0 0; padding-left: 1.2rem; display: grid; gap: .5rem; }
  .unranked { margin: 0; }
</style>
