<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type Category, type QuestionContent } from '$lib/api';
  import QuestionForm from '$lib/QuestionForm.svelte';
  import { session } from '$lib/session.svelte';

  interface AQ { id: string; categoryId: string; status: string; origin: string; content: QuestionContent; reportCount: number }
  interface AA { id: string; nickname: string; email: string | null; isGuest: boolean; isAdmin: boolean; gamesPlayed: number }

  let tab = $state<'questions' | 'accounts'>('questions');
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

  const STATUS: Record<string, string> = { unverified: 'Ungeprüft', pending: 'In Prüfung', approved: 'Im Spiel', locked: 'Gesperrt', removed: 'Entfernt' };

  async function loadQuestions() {
    const p = new URLSearchParams({ limit: String(LIMIT), offset: String(offset) });
    if (status) p.set('status', status);
    if (categoryId) p.set('categoryId', categoryId);
    if (search) p.set('search', search);
    try {
      const r = await api<{ questions: AQ[]; total: number }>('GET', `/admin/questions?${p}`);
      questions = r.questions;
      total = r.total;
      error = '';
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
  }

  async function loadAccounts() {
    try {
      accounts = (await api<{ accounts: AA[] }>('GET', `/admin/accounts?search=${encodeURIComponent(accountSearch)}`)).accounts;
      error = '';
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
  }

  onMount(async () => {
    await session.ensure().catch(() => {});
    categories = (await api<{ categories: Category[] }>('GET', '/categories').catch(() => ({ categories: [] }))).categories;
    await loadQuestions();
  });

  function filter(e: Event) {
    e.preventDefault();
    offset = 0;
    void loadQuestions();
  }

  async function setStatus(id: string, next: string, select?: HTMLSelectElement) {
    if (next === 'removed' && !confirm('Frage aus dem Spiel entfernen? Sie bleibt mit Verlauf gespeichert.')) {
      if (select) select.value = questions.find((q) => q.id === id)?.status ?? '';
      return;
    }
    try {
      await api('POST', `/admin/questions/${id}/status`, { status: next });
      await loadQuestions();
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
  }

  async function save(id: string, v: QuestionContent & { categoryId: string }) {
    try {
      await api('PUT', `/admin/questions/${id}`, v);
      editing = null;
      await loadQuestions();
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
  }

  async function toggleAdmin(a: AA) {
    try {
      await api('POST', `/admin/accounts/${a.id}/admin`, { isAdmin: !a.isAdmin });
      await loadAccounts();
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
  }
</script>

<div class="stack">
  <h1>Administration</h1>
  <div class="row">
    <button class:secondary={tab !== 'questions'} onclick={() => (tab = 'questions')}>Fragen</button>
    <button class:secondary={tab !== 'accounts'} onclick={() => { tab = 'accounts'; void loadAccounts(); }}>Konten</button>
  </div>
  {#if error}<p class="error">{error}</p>{/if}

  {#if tab === 'questions'}
    <form class="card stack" onsubmit={filter}>
      <div class="row wrap">
        <select bind:value={status} aria-label="Status">
          <option value="">Alle Status</option>
          {#each Object.entries(STATUS) as [k, v] (k)}<option value={k}>{v}</option>{/each}
        </select>
        <select bind:value={categoryId} aria-label="Kategorie">
          <option value="">Alle Kategorien</option>
          {#each categories as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
        </select>
      </div>
      <div class="row"><input bind:value={search} placeholder="Suche im Fragetext" /><button>Suchen</button></div>
    </form>
    <p class="muted">{total} Fragen</p>
    {#each questions as q (q.id)}
      <div class="card stack">
        {#if editing === q.id}
          <QuestionForm {categories} initial={{ ...q.content, categoryId: q.categoryId }} submitLabel="Speichern" onsubmit={(v) => save(q.id, v)} />
          <button class="secondary" onclick={() => (editing = null)}>Abbrechen</button>
        {:else}
          <div class="row between wrap">
            <span class="muted">{categories.find((c) => c.id === q.categoryId)?.name ?? q.categoryId} · {q.origin}{q.reportCount ? ` · ${q.reportCount} Meldungen` : ''}</span>
            <span class="badge">{STATUS[q.status] ?? q.status}</span>
          </div>
          <strong>{q.content.text}</strong>
          <div class="muted">{q.content.answers.map((a, i) => (i === q.content.correctIndex ? `✓ ${a}` : a)).join(' · ')}</div>
          <div class="row wrap">
            <button class="secondary" onclick={() => (editing = q.id)}>Bearbeiten</button>
            <label class="status">
              <span class="muted">Status</span>
              <select value={q.status} aria-label="Status der Frage" onchange={(e) => setStatus(q.id, e.currentTarget.value, e.currentTarget)}>
                {#each Object.entries(STATUS) as [k, v] (k)}
                  {#if k !== 'pending' || q.status === 'pending'}<option value={k}>{v}</option>{/if}
                {/each}
              </select>
            </label>
          </div>
        {/if}
      </div>
    {/each}
    <div class="row between">
      <button class="secondary" disabled={offset === 0} onclick={() => { offset = Math.max(0, offset - LIMIT); void loadQuestions(); }}>Zurück</button>
      <button class="secondary" disabled={offset + LIMIT >= total} onclick={() => { offset += LIMIT; void loadQuestions(); }}>Weiter</button>
    </div>
  {:else}
    <form class="card row" onsubmit={(e) => { e.preventDefault(); void loadAccounts(); }}>
      <input bind:value={accountSearch} placeholder="Spitzname oder E-Mail" /><button>Suchen</button>
    </form>
    {#each accounts as a (a.id)}
      <div class="card row between">
        <div>
          <strong>{a.nickname}</strong> {#if a.isGuest}<span class="badge">Gast</span>{/if}{#if a.isAdmin}<span class="badge turn">Admin</span>{/if}
          <div class="muted">{a.email ?? 'ohne E-Mail'} · {a.gamesPlayed} Partien</div>
        </div>
        {#if !a.isGuest}<button class="secondary" onclick={() => toggleAdmin(a)}>{a.isAdmin ? 'Admin entziehen' : 'Zum Admin machen'}</button>{/if}
      </div>
    {/each}
  {/if}
  <a href="/">Zurück</a>
</div>

<style>
  select { font: inherit; padding: 0.7rem; border-radius: 12px; border: 1px solid var(--border); background: var(--bg); color: var(--text); flex: 1; min-width: 0; }
  .status { display: flex; align-items: center; gap: 0.5rem; margin: 0; font-weight: 400; flex: 1; }
  .status select { padding: 0.5rem; }
</style>
