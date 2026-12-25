<script lang="ts">
  import { avatarOf, flameDays, nextUnlock, STREAK } from '@openquiz/core';
  import { onMount } from 'svelte';
  import { api, type PlayerStats } from '#lib/api.ts';
  import Avatar from '#lib/Avatar.svelte';
  import CategoryIcon from '#lib/CategoryIcon.svelte';
  import MasteryList from '#lib/MasteryList.svelte';
  import Shield from '#lib/Shield.svelte';
  import { session } from '#lib/session.svelte.ts';
  import { categoryName, i18n, t } from '#lib/i18n.svelte.ts';
  import { highlights, pct } from '#lib/stats.ts';
  import { unlockName, withUnlock } from '#lib/unlocks.ts';

  type Opponent = PlayerStats['mostWonAgainst'][number];
  type Choice = NonNullable<PlayerStats['mostChosen']>;

  let stats = $state<PlayerStats | null>(null);
  let error = $state('');
  let loading = $state(true);

  onMount(async () => {
    try {
      // Serie und längste Serie ändern sich beim Spielen; ein schon geladenes Konto wäre veraltet.
      if (session.account) void session.refresh().catch(() => {});
      await session.ensure();
      stats = await api('GET', '/me/stats');
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    } finally {
      loading = false;
    }
  });

  const unlock = $derived(session.account ? nextUnlock(session.account.level.level) : null);
  /** Was die Schutztage zuletzt getan haben und wann der nächste kommt. */
  const shieldText = $derived.by(() => {
    const account = session.account;
    if (!account) return '';
    const weekday = new Intl.DateTimeFormat(i18n.lang, { weekday: 'long', timeZone: 'UTC' });
    const bridged = account.streakWeek.filter((d) => d.kind === 'bridged').map((d) => weekday.format(new Date(`${d.date}T00:00:00Z`)));
    const used = bridged.length ? t('streak.bridged', { n: bridged.length, days: new Intl.ListFormat(i18n.lang).format(bridged) }) : '';
    const next = account.nextShieldIn === null ? t('streak.shieldsFull') : t('streak.nextShield', { n: account.nextShieldIn });
    return `${used} ${next}`.trim();
  });

  const share = (n: number) => (stats && stats.played ? pct(n / stats.played) : pct(null));
  const marked = $derived(stats ? highlights(stats.categories) : { top: [], flop: [] });
  /** Ein älterer selbst betriebener Server liefert `mastery` noch nicht; dort zählten die richtigen Antworten. */
  const mastery = $derived(
    stats?.mastery ?? stats?.categories.map((c) => ({ categoryId: c.categoryId, name: c.name, count: c.correct })) ?? [],
  );
  const tone = (c: PlayerStats['categories'][number]) => (marked.top.includes(c) ? 'top' : marked.flop.includes(c) ? 'flop' : '');
  const tiles = $derived(
    stats
      ? [
          { key: 'won', label: t('ps.won'), n: stats.won },
          { key: 'lost', label: t('ps.lost'), n: stats.lost },
          { key: 'drawn', label: t('ps.drawn'), n: stats.drawn },
        ]
      : [],
  );
</script>

<div class="stack">
  <div class="head">
    {#if session.account}<Avatar id={session.account.id} avatar={session.account.avatar} flame={flameDays(session.account.streakDays)} size={56} />{/if}
    <h1>{t('ps.title')}</h1>
  </div>
  {#if error}<p class="error">{error}</p>{/if}
  {#if session.account}
    <section class="card stack">
      <div class="row between">
        <h2>{t('home.level', { n: session.account.level.level })} · {t(`role.${session.role}` as const)}</h2>
        <span class="muted small">{session.account.level.into}/{session.account.level.span} XP</span>
      </div>
      <div class="meter" role="progressbar" aria-label={t('home.levelProgress')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(session.account.level.fraction * 100)}>
        <span style:width="{session.account.level.fraction * 100}%"></span>
      </div>
      {#if unlock}
        <div class="row between">
          <span class="muted small">{t('unlock.next', { level: unlock.level, name: unlockName(unlock) })}</span>
          <span class="next"><Avatar spec={withUnlock(avatarOf(session.account.id, session.account.avatar), unlock)} size={40} /></span>
        </div>
      {/if}
    </section>
  {/if}
  {#if session.account && session.account.longestStreak > 0}
    <section class="card stack">
      <div class="streaks">
        <div><span class="muted small">{t('streak.current')}</span><strong>{t('streak.days', { n: session.account.streakDays })}</strong></div>
        <div><span class="muted small">{t('streak.longest')}</span><strong>{t('streak.days', { n: session.account.longestStreak })}</strong></div>
      </div>
      <div class="row">
        <span class="shields" role="img" aria-label={t('streak.shields', { n: session.account.streakShields, max: STREAK.maxShields })}>
          {#each { length: STREAK.maxShields }, i}
            <Shield full={i < session.account.streakShields} />
          {/each}
        </span>
        <span class="muted small">{shieldText}</span>
      </div>
    </section>
  {/if}
  {#if loading}
    <p class="muted">{t('common.loading')}</p>
  {:else if stats}
    {#if stats.played === 0 && stats.answers === 0}
      <p class="card muted">{t('ps.empty')}</p>
    {:else}
      {#if stats.played > 0}
      <section class="card stack">
        <div class="played">
          <span class="big">{stats.played}</span>
          <span class="muted">{t('ps.played')}</span>
        </div>
        <div class="tiles">
          {#each tiles as tile (tile.key)}
            <div class="tile {tile.key}">
              <span class="tlabel">{tile.label}</span>
              <span class="tvalue">{tile.n}</span>
              <span class="muted small">{t('ps.rate', { rate: share(tile.n) })}</span>
            </div>
          {/each}
        </div>
        <div class="split" aria-hidden="true">
          {#each tiles as tile (tile.key)}
            {#if tile.n}<span class={tile.key} style:flex-grow={tile.n}></span>{/if}
          {/each}
        </div>
        <p class="muted small">{t('ps.hint')}</p>
      </section>
      {/if}

      <section class="card stack">
        <h2>{t('ps.accuracy')}</h2>
        {#if stats.accuracy === null}
          <p class="muted">{t('ps.noAnswers')}</p>
        {:else}
          <div class="played">
            <span class="big">{pct(stats.accuracy)}</span>
            <span class="muted">{t('ps.accuracyDetail', { correct: stats.correct, answers: stats.answers })}</span>
          </div>
          <div class="meter" role="meter" aria-label={t('ps.accuracy')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(stats.accuracy * 100)}>
            <span style:width="{stats.accuracy * 100}%"></span>
          </div>
          <h3>{t('ps.categories')}</h3>
          <ol class="cats">
            {#each stats.categories as c (c.categoryId)}
              {@const tn = tone(c)}
              <li class="cat {tn}">
                <CategoryIcon id={c.categoryId} size={28} />
                <span class="cname">
                  {categoryName(c.categoryId, c.name)}
                  {#if tn}<span class="flag {tn}">{tn === 'top' ? '▲ ' + t('ps.top') : '▼ ' + t('ps.flop')}</span>{/if}
                </span>
                <span class="rate">{pct(c.rate)}</span>
                <span class="muted small n">{t('ps.categoryAnswers', { correct: c.correct, answers: c.answers })}</span>
                <span class="meter thin" aria-hidden="true"><span style:width="{c.rate * 100}%"></span></span>
              </li>
            {/each}
          </ol>
          <p class="muted small">{t('ps.categoriesHint')} {t('ps.accuracyHint')}</p>
        {/if}
      </section>

      {#if mastery.length}<MasteryList categories={mastery} />{/if}

      <section class="card stack">
        <h2>{t('ps.choices')}</h2>
        {#if stats.mostChosen}
          {@render choice(t('ps.mostChosen'), stats.mostChosen)}
          {#if stats.leastChosen}{@render choice(t('ps.leastChosen'), stats.leastChosen)}{/if}
        {:else}
          <p class="muted">{t('ps.noChoice')}</p>
        {/if}
      </section>

      {#if stats.played > 0}
      <section class="card stack">
        <h2>{t('ps.mostWon')}</h2>
        {@render opponents(stats.mostWonAgainst, 'won', t('ps.noneWon'))}
      </section>
      <section class="card stack">
        <h2>{t('ps.mostLost')}</h2>
        {@render opponents(stats.mostLostAgainst, 'lost', t('ps.noneLost'))}
      </section>
      {/if}
    {/if}
  {/if}
  <a class="button secondary" href="/">{t('common.back')}</a>
</div>

{#snippet choice(label: string, c: Choice)}
  <div class="pick">
    <CategoryIcon id={c.categoryId} size={44} />
    <div class="ptext">
      <span class="muted small">{label}</span>
      <strong>{categoryName(c.categoryId, c.name)}</strong>
      <span class="muted small">{t('ps.chosenTimes', { picks: c.picks, offered: c.offered })}</span>
    </div>
  </div>
{/snippet}

{#snippet opponents(list: Opponent[], key: 'won' | 'lost', empty: string)}
  {#if list.length}
    <ol class="list">
      {#each list as o (o.accountId)}
        <li class="entry">
          <span class="face"><Avatar id={o.accountId} avatar={o.avatar} flame={o.flame} size={40} /></span>
          <span class="name">{o.nickname}{#if o.isGuest}<span class="badge">{t('common.guest')}</span>{/if}</span>
          <span class="count {key}">{o[key]}×</span>
          <span class="muted small record" title={t('ps.recordLabel', { won: o.won, lost: o.lost, drawn: o.drawn })}>
            {t('ps.record', { won: o.won, lost: o.lost, drawn: o.drawn })}
          </span>
        </li>
      {/each}
    </ol>
  {:else}
    <p class="muted">{empty}</p>
  {/if}
{/snippet}

<style>
  .streaks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
  .streaks div { display: grid; }
  .streaks strong { font-size: 1.3rem; font-variant-numeric: tabular-nums; }
  .shields { display: flex; flex: none; gap: 2px; line-height: 0; }
  .next { padding: 0.25rem 0.4rem; line-height: 0; }
  h2 { margin: 0; }
  .head { display: flex; align-items: center; gap: 0.75rem; }
  .head h1 { margin: 0; }
  .played { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 0.5rem; }
  .big { font-size: 2.25rem; font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; }
  .tile { display: grid; gap: 0.1rem; background: var(--bg); border-radius: 10px; padding: 0.6rem 0.75rem; }
  .tlabel { font-size: 0.8rem; color: var(--muted); }
  .tvalue { font-size: 1.5rem; font-weight: 800; font-variant-numeric: tabular-nums; }
  .tile.won .tvalue, .count.won { color: var(--ok); }
  .tile.lost .tvalue, .count.lost { color: var(--bad); }
  .split { display: flex; height: 8px; border-radius: 99px; overflow: hidden; gap: 2px; background: var(--border); }
  .split span { flex-basis: 0; }
  .split .won { background: var(--ok); }
  .split .lost { background: var(--bad); }
  .split .drawn { background: var(--muted); }
  .small { font-size: 0.85rem; }
  h3 { margin: 0.5rem 0 0; font-size: 1rem; }
  .meter { height: 10px; border-radius: 99px; background: var(--border); overflow: hidden; }
  .meter span { display: block; height: 100%; background: var(--primary); border-radius: 99px; }
  .meter.thin { grid-column: 1 / -1; height: 6px; }
  .cats { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.35rem; }
  .cat { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; gap: 0.25rem 0.6rem; align-items: center; padding: 0.5rem 0.6rem; border-radius: 10px; border: 1px solid transparent; }
  .cname { font-weight: 600; display: flex; flex-wrap: wrap; gap: 0.1rem 0.5rem; align-items: center; min-width: 0; }
  .rate { font-weight: 800; font-variant-numeric: tabular-nums; text-align: right; }
  .n { font-variant-numeric: tabular-nums; min-width: 2.6rem; text-align: right; }
  .flag { font-size: 0.7rem; font-weight: 800; letter-spacing: 0.02em; padding: 0.05rem 0.45rem; border-radius: 99px; white-space: nowrap; }
  .cat.top { background: var(--ok-bg); border-color: var(--ok); }
  .cat.top .rate, .flag.top { color: var(--ok); }
  .cat.top .meter span { background: var(--ok); }
  .cat.flop { background: var(--bad-bg); border-color: var(--bad); }
  .cat.flop .rate, .flag.flop { color: var(--bad); }
  .cat.flop .meter span { background: var(--bad); }
  .flag { background: var(--card); }
  .pick { display: flex; align-items: center; gap: 0.75rem; padding: 0.5rem 0.6rem; border-radius: 10px; background: var(--bg); }
  .ptext { display: grid; gap: 0.05rem; min-width: 0; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.15rem; }
  .entry { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0 0.75rem; align-items: center; padding: 0.4rem 0.5rem; border-radius: 8px; }
  .entry:nth-child(odd) { background: var(--bg); }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: flex; gap: 0.35rem; align-items: center; font-weight: 600; }
  .count { font-weight: 800; font-variant-numeric: tabular-nums; text-align: right; }
  .face { grid-row: span 2; line-height: 0; }
  .record { grid-column: 2 / -1; font-variant-numeric: tabular-nums; }
</style>
