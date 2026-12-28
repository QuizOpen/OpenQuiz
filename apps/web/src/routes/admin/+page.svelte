<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type ApiOutput, type Category, type QuestionDraft } from '#lib/api.ts';
  import QuestionImage from '#lib/QuestionImage.svelte';
  import QuestionForm from '#lib/QuestionForm.svelte';
  import StatsLine from '#lib/StatsLine.svelte';
  import StatsPanel from '#lib/StatsPanel.svelte';
  import QuestionView from '#lib/QuestionView.svelte';
  import { reviewTasks } from '#lib/review-tasks.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { categoryName, i18n, languageName, LANGS, t } from '#lib/i18n.svelte.ts';
  import { formatEstimate } from '#lib/estimate.ts';

  type AQ = ApiOutput<'GET', '/admin/questions'>['questions'][number];
  type AA = ApiOutput<'GET', '/admin/accounts'>['accounts'][number];

  let tab = $state<'questions' | 'stats' | 'accounts'>('questions');
  let categories = $state<Category[]>([]);
  let questions = $state<AQ[]>([]);
  let total = $state(0);
  let accounts = $state<AA[]>([]);
  let status = $state('');
  let only = $state('');
  let categoryId = $state('');
  let search = $state('');
  let language = $state('');
  let sort = $state<(typeof SORTS)[number]>('newest');
  let accountSearch = $state('');
  let accountStatus = $state('');
  let accountRole = $state('');
  // `null`, solange das Zahlenfeld leer ist.
  let minGames = $state<number | null>(null);
  let maxGames = $state<number | null>(null);
  let accountTotal = $state(0);
  let accountOffset = $state(0);
  let editing = $state<string | null>(null);
  let error = $state('');
  let offset = $state(0);
  const LIMIT = 25;

  const SORTS = ['newest', 'oldest', 'plays_desc', 'plays_asc', 'reports'] as const;
  const ROLES = ['player', 'author', 'reviewer', 'admin'] as const;
  const STATUSES = ['pending', 'approved', 'locked', 'removed'] as const;
  const statusLabel = (s: string) => ((STATUSES as readonly string[]).includes(s) ? t(`admin.status.${s as (typeof STATUSES)[number]}`) : s);

  async function loadQuestions() {
    try {
      // Leere Werte lässt `api` weg.
      const r = await api('GET', '/admin/questions', {
        query: { limit: LIMIT, offset, sort, only, status, categoryId, language, search },
      });
      questions = r.questions;
      total = r.total;
      error = '';
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  async function loadAccounts() {
    try {
      const r = await api('GET', '/admin/accounts', {
        query: {
          limit: LIMIT,
          offset: accountOffset,
          search: accountSearch,
          status: accountStatus,
          role: accountRole,
          minGames: minGames ?? undefined,
          maxGames: maxGames ?? undefined,
        },
      });
      // Die letzte Seite kann durch Löschen oder Rollenwechsel leer geworden sein.
      if (!r.accounts.length && accountOffset > 0) {
        accountOffset = Math.max(0, accountOffset - LIMIT);
        return loadAccounts();
      }
      accounts = r.accounts;
      accountTotal = r.total;
      error = '';
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  function filterAccounts(e: Event) {
    e.preventDefault();
    accountOffset = 0;
    void loadAccounts();
  }

  async function deleteAccount(a: AA) {
    if (!confirm(t('admin.confirmDelete', { name: a.nickname }))) return;
    try {
      await api('DELETE', '/admin/accounts/:id', { params: { id: a.id } });
      await loadAccounts();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  /** Kategorien, in die eine Frage wechseln kann: dieselbe Art, mit oder ohne Bild. */
  const sameType = (categoryId: string) => {
    const type = categories.find((c) => c.id === categoryId)?.questionType;
    return categories.filter((c) => c.questionType === type);
  };

  onMount(async () => {
    await session.ensure().catch(() => {});
    // Die Review-Seite verlinkt direkt auf die offenen Korrekturen.
    only = new URLSearchParams(location.search).get('only') ?? '';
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

  async function resolveCorrection(id: string, decision: 'apply' | 'withdraw') {
    if (decision === 'withdraw' && !confirm(t('admin.confirmWithdrawCorrection'))) return;
    try {
      await api('POST', '/admin/contributions/:id', { params: { id }, body: { decision } });
      await loadQuestions();
      void reviewTasks.refresh();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  async function save(id: string, v: QuestionDraft & { categoryId: string }) {
    try {
      await api('PUT', '/admin/questions/:id', { params: { id }, body: v });
      editing = null;
      await loadQuestions();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  async function toggleReviewer(a: AA) {
    if (!confirm(t(a.isReviewer ? 'admin.confirmRevokeReviewer' : 'admin.confirmMakeReviewer', { name: a.nickname }))) return;
    try {
      await api('POST', '/admin/accounts/:id/reviewer', { params: { id: a.id }, body: { isReviewer: !a.isReviewer } });
      await loadAccounts();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  async function toggleAdmin(a: AA) {
    if (!confirm(t(a.isAdmin ? 'admin.confirmRevokeAdmin' : 'admin.confirmMakeAdmin', { name: a.nickname }))) return;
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
      <select bind:value={only} onchange={filter} aria-label={t('admin.only')}>
        <option value="">{t('admin.only.all')}</option>
        <option value="reported">{t('admin.only.reported')}</option>
        <option value="correction">{t('admin.only.correction')}</option>
      </select>
      <div class="row wrap">
        <select bind:value={status} onchange={filter} aria-label={t('admin.status')}>
          <option value="">{t('admin.allStatus')}</option>
          {#each STATUSES as k (k)}<option value={k}>{statusLabel(k)}</option>{/each}
        </select>
        <select bind:value={categoryId} onchange={filter} aria-label={t('qf.category')}>
          <option value="">{t('admin.allCategories')}</option>
          {#each categories as c (c.id)}<option value={c.id}>{categoryName(c.id, c.name)}</option>{/each}
        </select>
      </div>
      <div class="row wrap">
        <select bind:value={language} onchange={filter} aria-label={t('stats.language')}>
          <option value="">{t('stats.allLanguages')}</option>
          {#each LANGS as l (l.code)}<option value={l.code}>{languageName(l.code)}</option>{/each}
        </select>
        <select bind:value={sort} onchange={filter} aria-label={t('stats.sort')}>
          {#each SORTS as s (s)}<option value={s}>{t(`admin.sort.${s}`)}</option>{/each}
        </select>
      </div>
      <div class="row"><input bind:value={search} placeholder={t('admin.searchText')} /><button>{t('common.search')}</button></div>
    </form>
    <p class="muted">{t('admin.questionCount', { n: total })}</p>
    {#each questions as q (q.id)}
      <div class="card stack">
        {#if editing === q.id}
          <QuestionForm categories={sameType(q.categoryId)} initial={{ ...q.content, categoryId: q.categoryId }} submitLabel={t('common.save')} onsubmit={(v) => save(q.id, v)} />
          <button class="secondary" onclick={() => (editing = null)}>{t('common.cancel')}</button>
        {:else}
          <div class="row between wrap">
            <span class="muted">{categoryName(q.categoryId, categories.find((c) => c.id === q.categoryId)?.name ?? q.categoryId)} · {q.language.toUpperCase()} · {q.origin} · {t('admin.plays', { n: q.plays })}{q.reportCount ? ` · ${t('admin.reports', { n: q.reportCount })}` : ''}</span>
            <span class="badge">{statusLabel(q.status)}</span>
          </div>
          {#if q.content.image}<div class="thumb"><QuestionImage image={q.content.image} credit={q.content.image.credit} /></div>{/if}
          <strong>{q.content.text}</strong>
          <div class="muted">
            {#if q.content.estimate}
              {@const e = q.content.estimate}✓ {formatEstimate(e.target, e, i18n.lang)} ({formatEstimate(e.min, e, i18n.lang)} – {formatEstimate(e.max, e, i18n.lang)})
            {:else}
              {q.content.answers.map((a, i) => (q.content.values ? `${i + 1}. ${a} (${q.content.values[i]})` : i === q.content.correctIndex ? `✓ ${a}` : a)).join(' · ')}
            {/if}
          </div>
          <StatsLine stats={q.stats} />
          {#each q.corrections as c (c.id)}
            <div class="correction stack">
              <strong>{c.own ? t('admin.ownCorrection') : t('admin.correctionBy', { name: c.author })}</strong>
              <QuestionView content={c.proposed} other={q.content} />
              {#if c.own}
                <div class="row wrap">
                  <button onclick={() => resolveCorrection(c.id, 'apply')}>{t('admin.applyCorrection')}</button>
                  <button class="secondary" onclick={() => resolveCorrection(c.id, 'withdraw')}>{t('admin.withdrawCorrection')}</button>
                </div>
              {:else}
                <a href="/review">{t('admin.decideInReview')}</a>
              {/if}
            </div>
          {/each}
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
    <form class="card stack" onsubmit={filterAccounts}>
      <div class="row wrap">
        <select bind:value={accountStatus} onchange={filterAccounts} aria-label={t('admin.status')}>
          <option value="">{t('admin.accountStatus.all')}</option>
          <option value="guest">{t('admin.accountStatus.guest')}</option>
          <option value="registered">{t('admin.accountStatus.registered')}</option>
        </select>
        <select bind:value={accountRole} onchange={filterAccounts} aria-label={t('admin.role')}>
          <option value="">{t('admin.allRoles')}</option>
          {#each ROLES as r (r)}<option value={r}>{t(`role.${r}`)}</option>{/each}
        </select>
      </div>
      <div class="row">
        <input type="number" min="0" step="1" bind:value={minGames} placeholder={t('admin.minGames')} aria-label={t('admin.minGames')} />
        <input type="number" min="0" step="1" bind:value={maxGames} placeholder={t('admin.maxGames')} aria-label={t('admin.maxGames')} />
      </div>
      <div class="row"><input bind:value={accountSearch} placeholder={t('admin.accountSearch')} /><button>{t('common.search')}</button></div>
    </form>
    <p class="muted">{t('admin.accountCount', { n: accountTotal })}</p>
    {#each accounts as a (a.id)}
      <div class="card row between wrap">
        <div>
          <strong>{a.nickname}</strong> {#if a.isGuest}<span class="badge">{t('common.guest')}</span>{:else}<span class="badge" class:turn={a.isAdmin}>{t(`role.${a.role}`)}</span>{/if}
          <div class="muted">{a.email ?? t('admin.noEmail')} · {t('common.games', { n: a.gamesPlayed })}</div>
        </div>
        <div class="row wrap">
          <!-- Admins prüfen ohnehin; wer die Rolle selbst erreicht hat, braucht keine Ernennung. -->
          {#if !a.isGuest && !a.isAdmin && (a.isReviewer || a.role !== 'reviewer')}<button class="secondary" onclick={() => toggleReviewer(a)}>{a.isReviewer ? t('admin.revokeReviewer') : t('admin.makeReviewer')}</button>{/if}
          {#if !a.isGuest}<button class="secondary" onclick={() => toggleAdmin(a)}>{a.isAdmin ? t('admin.revokeAdmin') : t('admin.makeAdmin')}</button>{/if}
          {#if a.id !== session.account?.id}<button class="danger" onclick={() => deleteAccount(a)}>{t('admin.delete')}</button>{/if}
        </div>
      </div>
    {:else}
      <p class="muted">{t('admin.noAccounts')}</p>
    {/each}
    <div class="row between">
      <button class="secondary" disabled={accountOffset === 0} onclick={() => { accountOffset = Math.max(0, accountOffset - LIMIT); void loadAccounts(); }}>{t('common.back')}</button>
      <button class="secondary" disabled={accountOffset + LIMIT >= accountTotal} onclick={() => { accountOffset += LIMIT; void loadAccounts(); }}>{t('admin.next')}</button>
    </div>
  {/if}
  <a class="button secondary" href="/">{t('common.back')}</a>
</div>

<style>
  select { font: inherit; padding: 0.7rem; border-radius: 12px; border: 1px solid var(--border); background: var(--bg); color: var(--text); flex: 1; min-width: 0; }
  .thumb { --image-height: 9rem; }
  .correction { border-left: 3px solid var(--accent); padding-left: 0.75rem; }
  .status { display: flex; align-items: center; gap: 0.5rem; margin: 0; font-weight: 400; flex: 1; }
  .status select { padding: 0.5rem; }
</style>
