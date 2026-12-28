<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type ApiOutput, type Category } from './api';
  import { categoryName, i18n, languageName, LANGS, t } from './i18n.svelte';
  import CategoryIcon from './CategoryIcon.svelte';
  import StatsLine from './StatsLine.svelte';
  import { average, nextSort, pct, perQuestion, shortCount, sortCategories, sortPlayers, type CategorySort, type CategorySortKey, type PlayerSort, type PlayerSortKey, type Sort } from './stats';
  import QuestionImage from './QuestionImage.svelte';

  type Overview = ApiOutput<'GET', '/admin/stats/overview'>;
  type Row = ApiOutput<'GET', '/admin/stats/questions'>['questions'][number];

  let { categories }: { categories: Category[] } = $props();

  const SORTS = ['rate_desc', 'rate_asc', 'answers', 'discrimination', 'timeouts'] as const;
  const FLAGS = ['suspicious', 'negative_discrimination'] as const;
  const LIMIT = 25;

  let days = $state(30);
  let language = $state('');
  let overview = $state<Overview | null>(null);
  let rows = $state<Row[]>([]);
  let total = $state(0);
  let minAnswers = $state(20);
  let categoryId = $state('');
  let sort = $state<(typeof SORTS)[number]>('rate_desc');
  let flag = $state('');
  let includeFew = $state(false);
  let offset = $state(0);
  let error = $state('');
  let playerSort = $state<PlayerSort>({ key: 'answers', descending: true });
  const players = $derived(sortPlayers(overview?.topPlayers ?? [], playerSort));
  const PLAYER_COLUMNS: { key: PlayerSortKey; label: () => string }[] = [
    { key: 'nickname', label: () => t('stats.col.player') },
    { key: 'rate', label: () => t('stats.col.rate') },
    { key: 'answers', label: () => t('stats.col.answers') },
    { key: 'games', label: () => t('stats.col.games') },
    { key: 'elo', label: () => 'Elo' },
  ];

  let categorySort = $state<CategorySort | null>(null);
  const categoryRows = $derived(sortCategories(overview?.categories ?? [], categorySort, (c) => categoryName(c.id, c.name)));
  const CATEGORY_COLUMNS: { key: CategorySortKey; label: () => string }[] = [
    { key: 'name', label: () => t('stats.col.category') },
    { key: 'questions', label: () => t('stats.col.questions') },
    { key: 'rate', label: () => t('stats.col.rate') },
    { key: 'answers', label: () => t('stats.col.answers') },
    { key: 'perQuestion', label: () => t('stats.col.perQuestion') },
    { key: 'picked', label: () => t('stats.col.picked') },
  ];

  /** Lage der mittleren Trefferquote zum Zielbereich. */
  const verdict = $derived.by(() => {
    const m = overview?.players.median;
    if (!overview || m === null || m === undefined) return null;
    const { low, high } = overview.config.target;
    return m > high ? 'above' : m < low ? 'below' : 'within';
  });

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : t('common.error'));

  async function loadOverview() {
    try {
      const query: Record<string, string> = { days: String(days) };
      if (language) query.language = language;
      overview = await api('GET', '/admin/stats/overview', { query });
      error = '';
    } catch (e) {
      fail(e);
    }
  }

  async function loadQuestions() {
    try {
      const query: Record<string, string> = { sort, limit: String(LIMIT), offset: String(offset) };
      if (language) query.language = language;
      if (categoryId) query.categoryId = categoryId;
      if (flag) query.flag = flag;
      if (includeFew) query.includeFew = '1';
      const r = await api('GET', '/admin/stats/questions', { query });
      rows = r.questions;
      total = r.total;
      minAnswers = r.minAnswers;
      error = '';
    } catch (e) {
      fail(e);
    }
  }

  function reload() {
    offset = 0;
    void loadOverview();
    void loadQuestions();
  }

  onMount(reload);
</script>

{#snippet sortHeader<K extends string>(columns: { key: K; label: () => string }[], current: Sort<K> | null, select: (next: Sort<K>) => void)}
  <tr>
    {#each columns as col (col.key)}
      {@const active = current?.key === col.key}
      <th aria-sort={active ? (current?.descending ? 'descending' : 'ascending') : undefined}>
        <button type="button" class="sort" class:active onclick={() => select(nextSort(current, col.key))}>
          {col.label()}<span class="arrow" aria-hidden="true">{active ? (current?.descending ? '▼' : '▲') : ''}</span>
        </button>
      </th>
    {/each}
  </tr>
{/snippet}

<div class="stack">
  {#if error}<p class="error">{error}</p>{/if}
  <div class="row wrap">
    <select bind:value={language} onchange={reload} aria-label={t('stats.language')}>
      <option value="">{t('stats.allLanguages')}</option>
      {#each LANGS as l (l.code)}<option value={l.code}>{languageName(l.code)}</option>{/each}
    </select>
    <select bind:value={days} onchange={reload} aria-label={t('stats.days')}>
      {#each [7, 30, 90, 365] as d (d)}<option value={d}>{t('stats.daysN', { n: d })}</option>{/each}
    </select>
  </div>

  {#if overview}
    <div class="card stack">
      <h2>{t('stats.kpi')}</h2>
      {#if overview.players.median === null}
        <p class="muted">{t('stats.kpiEmpty', { min: overview.config.minRandomGames })}</p>
      {:else}
        <div class="row wrap">
          <span class="kpi">{pct(overview.players.median)}</span>
          {#if verdict}<span class="badge {verdict}">{t(`stats.verdict.${verdict}`)}</span>{/if}
        </div>
        <p class="muted">
          {t('stats.kpiHint', {
            counted: overview.players.counted,
            min: overview.config.minRandomGames,
            low: pct(overview.config.target.low),
            high: pct(overview.config.target.high),
          })}
          {t('stats.quartiles', { p25: pct(overview.players.p25), p75: pct(overview.players.p75) })}
        </p>
      {/if}
      <div class="row wrap">
        {#each overview.answers as m (m.mode)}
          <span class="muted">{t(`stats.mode.${m.mode}`)}: <strong>{pct(m.rate)}</strong> · {t('stats.answers', { n: m.answers })} · {t('stats.timeouts', { n: m.timeouts })}</span>
        {/each}
      </div>
    </div>

    <div class="card stack">
      <h2>{t('stats.categories')}</h2>
      <div class="scroll">
        <table class="categories">
          <thead>{@render sortHeader(CATEGORY_COLUMNS, categorySort, (s) => (categorySort = s))}</thead>
          <tbody>
            {#each categoryRows as c (c.id)}
              <tr>
                <td class="catcell"><CategoryIcon id={c.id} size={20} /> {categoryName(c.id, c.name)}</td>
                <td title={String(c.questions)}>{shortCount(c.questions, i18n.lang)}</td>
                <td>{pct(c.rate)}</td>
                <td title={String(c.answers)}>{shortCount(c.answers, i18n.lang)}</td>
                <td>{average(perQuestion(c), i18n.lang)}</td>
                <td title={`${c.chosen}/${c.offered}`}>
                  {c.offered ? pct(c.chosen / c.offered) : '–'}
                  {#if c.offered}<span class="counts muted">{shortCount(c.chosen, i18n.lang)}/{shortCount(c.offered, i18n.lang)}</span>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="muted small">{t('stats.pickHint')}</p>
    </div>

    <div class="card stack">
      <h2>{t('stats.players')}</h2>
      <div class="scroll">
        <table>
          <thead>
            {@render sortHeader(PLAYER_COLUMNS, playerSort, (s) => (playerSort = s))}
          </thead>
          <tbody>
            {#each players as p (p.id)}
              <tr>
                <td>{p.nickname}{#if p.isGuest} <span class="badge">{t('common.guest')}</span>{/if}</td>
                <td>{pct(p.rate)}</td>
                <td>{p.answers}</td>
                <td>{p.games}</td>
                <td>{p.elo}</td>
              </tr>
            {:else}
              <tr><td colspan="5" class="muted">{t('stats.noPlayers')}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {/if}

  <h2>{t('stats.questions')}</h2>
  <form class="card stack" onsubmit={(e) => { e.preventDefault(); offset = 0; void loadQuestions(); }}>
    <div class="row wrap">
      <select bind:value={categoryId} aria-label={t('qf.category')}>
        <option value="">{t('admin.allCategories')}</option>
        {#each categories as c (c.id)}<option value={c.id}>{categoryName(c.id, c.name)}</option>{/each}
      </select>
      <select bind:value={sort} aria-label={t('stats.sort')}>
        {#each SORTS as s (s)}<option value={s}>{t(`stats.sort.${s}`)}</option>{/each}
      </select>
      <select bind:value={flag} aria-label={t('stats.flag')}>
        <option value="">{t('stats.flag.all')}</option>
        {#each FLAGS as f (f)}<option value={f}>{t(`stats.flag.${f}`)}</option>{/each}
      </select>
    </div>
    <label class="check"><input type="checkbox" bind:checked={includeFew} /> {t('stats.includeFew', { n: minAnswers })}</label>
    <button>{t('common.search')}</button>
  </form>
  <p class="muted">{t('admin.questionCount', { n: total })}</p>
  {#each rows as r (r.questionId)}
    <div class="card stack">
      <span class="muted small">{categoryName(r.categoryId, categories.find((c) => c.id === r.categoryId)?.name ?? r.categoryId)} · {r.language.toUpperCase()} · {t(`admin.status.${r.status as 'approved'}`)}</span>
      {#if r.image}<div class="thumb"><QuestionImage image={r.image} credit={r.image.credit} /></div>{/if}
      <strong>{r.text}</strong>
      <StatsLine stats={r.stats} answers={r.values ? undefined : r.answers} correctIndex={r.correctIndex} />
    </div>
  {:else}
    <p class="muted">{t('stats.none')}</p>
  {/each}
  <div class="row between">
    <button class="secondary" disabled={offset === 0} onclick={() => { offset = Math.max(0, offset - LIMIT); void loadQuestions(); }}>{t('common.back')}</button>
    <button class="secondary" disabled={offset + LIMIT >= total} onclick={() => { offset += LIMIT; void loadQuestions(); }}>{t('admin.next')}</button>
  </div>
</div>

<style>
  .thumb { --image-height: 9rem; }
  select { font: inherit; padding: 0.7rem; border-radius: 12px; border: 1px solid var(--border); background: var(--bg); color: var(--text); flex: 1; min-width: 0; }
  .catcell { white-space: nowrap; }
  .catcell :global(.cat-icon) { margin-right: 0.3rem; }
  .kpi { font-size: 2rem; font-weight: 700; font-variant-numeric: tabular-nums; }
  .badge.within { background: var(--ok-bg); color: var(--ok); }
  .badge.above, .badge.below { background: var(--bad-bg); color: var(--bad); }
  .scroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
  th, td { text-align: left; padding: 0.35rem 0.5rem; border-bottom: 1px solid var(--border); white-space: nowrap; }
  th { color: var(--muted); font-weight: 600; }
  /* Sechs Spalten: enger als die übrigen Tabellen, und beim seitlichen Scrollen bleibt der Name stehen. */
  .categories th, .categories td { padding-inline: 0.25rem; }
  .categories th:first-child, .categories td:first-child { position: sticky; left: 0; background: var(--card); white-space: normal; }
  .counts { display: block; font-size: 0.75rem; }
  .sort { background: none; border: 0; border-radius: 4px; padding: 0; color: inherit; font: inherit; font-weight: 600; }
  .sort.active { color: var(--text); }
  .arrow { display: inline-block; width: 1em; font-size: 0.7em; }
  td:not(:first-child), th:not(:first-child) { text-align: right; font-variant-numeric: tabular-nums; }
  .small { font-size: 0.85rem; }
  .check { display: flex; align-items: center; gap: 0.5rem; font-weight: 400; }
  .check input { width: auto; }
</style>
