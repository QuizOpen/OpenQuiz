<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type Category, type QuestionContent } from '$lib/api';
  import QuestionForm from '$lib/QuestionForm.svelte';
  import { session } from '$lib/session.svelte';
  import { i18n, languageName, t } from '$lib/i18n.svelte';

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
      error = e instanceof Error ? e.message : t('common.error');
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
        message = t('contrib.thanksCorrection');
      } else {
        await api('POST', '/contributions', { categoryId, ...content });
        message = t('contrib.thanksQuestion');
      }
      formKey++;
      await loadMine();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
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
  <h1>{t('contrib.title')}</h1>
  {#if !ready}
    <p class="muted">{t('common.loading')}</p>
  {:else if !canContribute}
    <div class="card stack">
      <p>{t('contrib.requirements')}</p>
      <ul>
        <li class:done={(session.progress?.gamesPlayed ?? 0) >= 15}>{t('contrib.reqGames', { n: session.progress?.gamesPlayed ?? 0 })}</li>
        <li class:done={(session.progress?.accountAgeDays ?? 0) >= 7}>{t('contrib.reqAge', { n: session.progress?.accountAgeDays ?? 0 })}</li>
        <li class:done={!session.account?.isGuest}>{t('contrib.reqSecured')}</li>
      </ul>
      {#if session.account?.isGuest}<a class="button" href="/login">{t('contrib.secure')}</a>{/if}
      <p class="muted">{t('contrib.meanwhile')}</p>
    </div>
  {:else}
    <div class="card stack">
      {#if correction}
        <h2>{t('contrib.suggestCorrection')}</h2>
        <p class="muted">{t('contrib.correctionHint')}</p>
        <button class="secondary" onclick={dropCorrection}>{t('contrib.newInstead')}</button>
      {:else}
        <h2>{t('contrib.submitNew')}</h2>
        <p class="muted">{t('contrib.language', { language: languageName(i18n.lang) })}</p>
      {/if}
      {#key formKey}
        <QuestionForm
          {categories}
          fixedCategory={!!correction}
          initial={correction ? { ...correction.content, categoryId: correction.categoryId } : {}}
          submitLabel={correction ? t('contrib.submitCorrection') : t('contrib.submitQuestion')}
          {busy}
          onsubmit={submit}
        />
      {/key}
      {#if message}<p class="pill-ok">{message}</p>{/if}
      {#if error}<p class="error">{error}</p>{/if}
    </div>

    {#if mine.length}
      <section class="stack">
        <h2>{t('contrib.mine')}</h2>
        {#each mine as c (c.id)}
          <div class="card">
            <div class="row between">
              <strong>{c.text}</strong>
              <span class="badge" class:turn={c.status === 'accepted'}>{t(`contrib.status.${c.status}` as const)}</span>
            </div>
            <div class="muted">{c.kind === 'correction' ? t('contrib.kind.correction') : t('contrib.kind.new')}{c.reviewNote ? ` · „${c.reviewNote}"` : ''}</div>
          </div>
        {/each}
      </section>
    {/if}
  {/if}
  <a href="/">{t('common.back')}</a>
</div>

<style>
  .done { color: var(--ok); }
  ul { padding-left: 1.2rem; margin: 0; }
</style>
