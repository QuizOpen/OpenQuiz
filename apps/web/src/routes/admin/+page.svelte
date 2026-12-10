<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type ApiOutput, type Category, type QuestionContent } from '#lib/api.ts';
  import QuestionForm from '#lib/QuestionForm.svelte';
  import StatsLine from '#lib/StatsLine.svelte';
  import StatsPanel from '#lib/StatsPanel.svelte';
  import { session } from '#lib/session.svelte.ts';
  import { categoryName, t } from '#lib/i18n.svelte.ts';

  type AQ = ApiOutput<'GET', '/admin/questions'>['questions'][number];
  type AA = ApiOutput<'GET', '/admin/accounts'>['accounts'][number];

  let tab = $state<'questions' | 'stats' | 'accounts'>('questions');
  let categories = $state<Category[]>([]);
  let questions = $state<AQ[]>([]);
  let total = $state(0);
  let accounts = $state<AA[]>([]);
  let status = $state('');
  let categoryId = $state('');
  let search = $state('');
  let accountSearch = $state('');
  let editing = $state<string | null>(null);
  let error = $state('');
  let offset = $state(0);
  const LIMIT = 25;

  const STATUSES = ['unverified', 'pending', 'approved', 'locked', 'removed'] as const;
  const statusLabel = (s: string) => ((STATUSES as readonly string[]).includes(s) ? t(`admin.status.${s as (typeof STATUSES)[number]}`) : s);

  async function loadQuestions() {
    const p = new URLSearchParams({ limit: String(LIMIT), offset: String(offset) });
    if (status) p.set('status', status);
    if (categoryId) p.set('categoryId', categoryId);
    if (search) p.set('search', search);
    try {
      const r = await api('GET', '/admin/questions', { query: Object.fromEntries(p) });
      questions = r.questions;
      total = r.total;
      error = '';
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  async function loadAccounts() {
    try {
      accounts = (await api('GET', '/admin/accounts', { query: { search: accountSearch } })).accounts;
      error = '';
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  onMount(async () => {
    await session.ensure().catch(() => {});
    categories = (await api('GET', '/categories').catch(() => ({ categories: [] }))).categories;
    await loadQuestions();
  });

  function filter(e: Event) {
    e.preventDefault();
    offset = 0;
    void loadQuestions();
  }

  async function setStatus(id: string, next: string, select?: HTMLSelectElement) {
    if (next === 'removed' && !confirm(t('admin.confirmRemove'))) {
      if (select) select.value = questions.find((q) => q.id === id)?.status ?? '';
      return;
    }
    try {
      await api('POST', '/admin/questions/:id/status', { params: { id }, body: { status: next } });
      await loadQuestions();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  async function save(id: string, v: QuestionContent & { categoryId: string }) {
    try {
      await api('PUT', '/admin/questions/:id', { params: { id }, body: v });
      editing = null;
      await loadQuestions();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  async function toggleAdmin(a: AA) {
    try {
      await api('POST', '/admin/accounts/:id/admin', { params: { id: a.id }, body: { isAdmin: !a.isAdmin } });
      await loadAccounts();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }
</script>

<div class="stack">
  <h1>Administration</h1>
  <div class="row">
    <button class:secondary={tab !== 'questions'} onclick={() => (tab = 'questions')}>{t('admin.questions')}</button>
    <button class:secondary={tab !== 'stats'} onclick={() => (tab = 'stats')}>{t('stats.tab')}</button>
    <button class:secondary={tab !== 'accounts'} onclick={() => { tab = 'accounts'; void loadAccounts(); }}>{t('admin.accounts')}</button>
  </div>
  {#if error}<p class="error">{error}</p>{/if}

  {#if tab === 'questions'}
    <form class="card stack" onsubmit={filter}>
      <div class="row wrap">
        <select bind:value={status} aria-label={t('admin.status')}>
          <option value="">{t('admin.allStatus')}</option>
          {#each STATUSES as k (k)}<option value={k}>{statusLabel(k)}</option>{/each}
        </select>
        <select bind:value={categoryId} aria-label={t('qf.category')}>
          <option value="">{t('admin.allCategories')}</option>
          {#each categories as c (c.id)}<option value={c.id}>{categoryName(c.id, c.name)}</option>{/each}
        </select>
      </div>
      <div class="row"><input bind:value={search} placeholder={t('admin.searchText')} /><button>{t('common.search')}</button></div>
    </form>
    <p class="muted">{t('admin.questionCount', { n: total })}</p>
    {#each questions as q (q.id)}
      <div class="card stack">
        {#if editing === q.id}
          <QuestionForm {categories} initial={{ ...q.content, categoryId: q.categoryId }} submitLabel={t('common.save')} onsubmit={(v) => save(q.id, v)} />
          <button class="secondary" onclick={() => (editing = null)}>{t('common.cancel')}</button>
        {:else}
          <div class="row between wrap">
            <span class="muted">{categoryName(q.categoryId, categories.find((c) => c.id === q.categoryId)?.name ?? q.categoryId)} · {q.language.toUpperCase()} · {q.origin}{q.reportCount ? ` · ${t('admin.reports', { n: q.reportCount })}` : ''}</span>
            <span class="badge">{statusLabel(q.status)}</span>
          </div>
          <strong>{q.content.text}</strong>
          <div class="muted">{q.content.answers.map((a, i) => (i === q.content.correctIndex ? `✓ ${a}` : a)).join(' · ')}</div>
          <StatsLine stats={q.stats} />
          <div class="row wrap">
            <button class="secondary" onclick={() => (editing = q.id)}>{t('admin.edit')}</button>
            <label class="status">
              <span class="muted">{t('admin.status')}</span>
              <select value={q.status} aria-label={t('admin.questionStatus')} onchange={(e) => setStatus(q.id, e.currentTarget.value, e.currentTarget)}>
                {#each STATUSES as k (k)}
                  {#if k !== 'pending' || q.status === 'pending'}<option value={k}>{statusLabel(k)}</option>{/if}
                {/each}
              </select>
            </label>
          </div>
        {/if}
      </div>
    {/each}
    <div class="row between">
      <button class="secondary" disabled={offset === 0} onclick={() => { offset = Math.max(0, offset - LIMIT); void loadQuestions(); }}>{t('common.back')}</button>
      <button class="secondary" disabled={offset + LIMIT >= total} onclick={() => { offset += LIMIT; void loadQuestions(); }}>{t('admin.next')}</button>
    </div>
  {:else if tab === 'stats'}
    <StatsPanel {categories} />
  {:else}
    <form class="card row" onsubmit={(e) => { e.preventDefault(); void loadAccounts(); }}>
      <input bind:value={accountSearch} placeholder={t('admin.accountSearch')} /><button>{t('common.search')}</button>
    </form>
    {#each accounts as a (a.id)}
      <div class="card row between">
        <div>
          <strong>{a.nickname}</strong> {#if a.isGuest}<span class="badge">{t('common.guest')}</span>{/if}{#if a.isAdmin}<span class="badge turn">Admin</span>{/if}
          <div class="muted">{a.email ?? t('admin.noEmail')} · {t('common.games', { n: a.gamesPlayed })}</div>
        </div>
        {#if !a.isGuest}<button class="secondary" onclick={() => toggleAdmin(a)}>{a.isAdmin ? t('admin.revokeAdmin') : t('admin.makeAdmin')}</button>{/if}
      </div>
    {/each}
  {/if}
  <a class="button secondary" href="/">{t('common.back')}</a>
</div>

<style>
  select { font: inherit; padding: 0.7rem; border-radius: 12px; border: 1px solid var(--border); background: var(--bg); color: var(--text); flex: 1; min-width: 0; }
  .status { display: flex; align-items: center; gap: 0.5rem; margin: 0; font-weight: 400; flex: 1; }
  .status select { padding: 0.5rem; }
</style>
