<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type Category, type QuestionContent } from '$lib/api';
  import QuestionForm from '$lib/QuestionForm.svelte';
  import { session } from '$lib/session.svelte';

  interface Mine { id: string; kind: string; status: 'pending' | 'accepted' | 'rejected'; text: string; reviewNote: string | null }
  interface Correction { questionId: string; categoryId: string; content: QuestionContent }

  let categories = $state<Category[]>([]);
  let mine = $state<Mine[]>([]);
  let correction = $state<Correction | null>(null);
  let ready = $state(false);
  let busy = $state(false);
  let message = $state('');
  let error = $state('');
  let formKey = $state(0);

  const canContribute = $derived(session.role !== 'player');
  const STATUS = { pending: 'In Prüfung', accepted: 'Angenommen', rejected: 'Abgelehnt' } as const;

  async function loadMine() {
    mine = (await api<{ contributions: Mine[] }>('GET', '/contributions')).contributions;
  }

  onMount(async () => {
    try {
      await session.ensure();
      categories = (await api<{ categories: Category[] }>('GET', '/categories')).categories;
      const stored = sessionStorage.getItem('oq_correction');
      if (stored) correction = JSON.parse(stored);
      if (canContribute) await loadMine();
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
    ready = true;
  });

  async function submit(v: QuestionContent & { categoryId: string }) {
    busy = true;
    error = message = '';
    try {
      const { categoryId, ...content } = v;
      if (correction) {
        await api('POST', `/questions/${correction.questionId}/corrections`, content);
        sessionStorage.removeItem('oq_correction');
        correction = null;
        message = 'Danke! Deine Korrektur wird geprüft.';
      } else {
        await api('POST', '/contributions', { categoryId, ...content });
        message = 'Danke! Deine Frage wird geprüft.';
      }
      formKey++;
      await loadMine();
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
    busy = false;
  }

  function dropCorrection() {
    sessionStorage.removeItem('oq_correction');
    correction = null;
    formKey++;
  }
</script>

<div class="stack">
  <h1>Fragen beisteuern</h1>
  {#if !ready}
    <p class="muted">Lade …</p>
  {:else if !canContribute}
    <div class="card stack">
      <p>Fragen einreichen und korrigieren dürfen Spieler mit etwas Erfahrung. So stellen wir die Qualität sicher.</p>
      <ul>
        <li class:done={(session.progress?.gamesPlayed ?? 0) >= 15}>Mindestens 15 Partien gespielt ({session.progress?.gamesPlayed ?? 0}/15)</li>
        <li class:done={(session.progress?.accountAgeDays ?? 0) >= 7}>Konto mindestens 7 Tage alt ({session.progress?.accountAgeDays ?? 0}/7)</li>
        <li class:done={!session.account?.isGuest}>Konto per E-Mail gesichert</li>
      </ul>
      {#if session.account?.isGuest}<a class="button" href="/login">Konto sichern</a>{/if}
      <p class="muted">Bis dahin kannst du Fragen im Spiel als falsch melden.</p>
    </div>
  {:else}
    <div class="card stack">
      {#if correction}
        <h2>Korrektur vorschlagen</h2>
        <p class="muted">Ändere, was falsch oder missverständlich ist. Ein Reviewer prüft deinen Vorschlag.</p>
        <button class="secondary" onclick={dropCorrection}>Stattdessen eine neue Frage einreichen</button>
      {:else}
        <h2>Neue Frage einreichen</h2>
      {/if}
      {#key formKey}
        <QuestionForm
          {categories}
          fixedCategory={!!correction}
          initial={correction ? { ...correction.content, categoryId: correction.categoryId } : {}}
          submitLabel={correction ? 'Korrektur einreichen' : 'Frage einreichen'}
          {busy}
          onsubmit={submit}
        />
      {/key}
      {#if message}<p class="pill-ok">{message}</p>{/if}
      {#if error}<p class="error">{error}</p>{/if}
    </div>

    {#if mine.length}
      <section class="stack">
        <h2>Meine Beiträge</h2>
        {#each mine as c (c.id)}
          <div class="card">
            <div class="row between">
              <strong>{c.text}</strong>
              <span class="badge" class:turn={c.status === 'accepted'}>{STATUS[c.status]}</span>
            </div>
            <div class="muted">{c.kind === 'correction' ? 'Korrektur' : 'Neue Frage'}{c.reviewNote ? ` · „${c.reviewNote}"` : ''}</div>
          </div>
        {/each}
      </section>
    {/if}
  {/if}
  <a href="/">Zurück</a>
</div>

<style>
  .done { color: var(--ok); }
  ul { padding-left: 1.2rem; margin: 0; }
</style>
