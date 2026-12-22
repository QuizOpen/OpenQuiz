<script lang="ts">
  import { onMount } from 'svelte';
  import { TEXT_QUESTION_TYPE } from '@openquiz/core';
  import { api, type ApiOutput, type Category, type QuestionContent, type QuestionDraft } from '#lib/api.ts';
  import { NEWS_CATEGORY_ID } from '#lib/categoryIcons.ts';
  import QuestionForm from '#lib/QuestionForm.svelte';
  import { session } from '#lib/session.svelte.ts';
  import { i18n, languageName, t } from '#lib/i18n.svelte.ts';

  type Mine = ApiOutput<'GET', '/contributions'>['contributions'][number];
  interface Correction { questionId: string; categoryId: string; content: QuestionContent }

  let categories = $state<Category[]>([]);
  let mine = $state<Mine[]>([]);
  let correction = $state<Correction | null>(null);
  let ready = $state(false);
  let busy = $state(false);
  let message = $state('');
  let error = $state('');
  let formKey = $state(0);

  const canContribute = $derived(session.can('submit_question'));

  async function loadMine() {
    mine = (await api('GET', '/contributions')).contributions;
  }

  onMount(async () => {
    try {
      await session.ensure();
      categories = (await api('GET', '/categories')).categories;
      const stored = sessionStorage.getItem('oq_correction');
      if (stored) correction = JSON.parse(stored);
      if (canContribute) await loadMine();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
    ready = true;
  });

  async function submit(v: QuestionDraft & { categoryId: string }) {
    busy = true;
    error = message = '';
    try {
      const { categoryId, ...content } = v;
      if (correction) {
        const res = await api('POST', '/questions/:id/corrections', { params: { id: correction.questionId }, body: content });
        sessionStorage.removeItem('oq_correction');
        correction = null;
        message = t(res.contributionId ? 'contrib.thanksCorrection' : res.locked ? 'contrib.thanksNewsCorrection' : 'contrib.thanksNewsCorrectionOpen');
      } else {
        await api('POST', '/contributions', { body: { categoryId, ...content } });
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
        <p class="muted">{t(correction.categoryId === NEWS_CATEGORY_ID ? 'contrib.correctionHintNews' : 'contrib.correctionHint')}</p>
        <button class="secondary" onclick={dropCorrection}>{t('contrib.newInstead')}</button>
      {:else}
        <h2>{t('contrib.submitNew')}</h2>
        <p class="muted">{t('contrib.language', { language: languageName(i18n.lang) })}</p>
      {/if}
      {#key formKey}
        <QuestionForm
          categories={correction ? categories : categories.filter((c) => c.id !== NEWS_CATEGORY_ID && c.questionType === TEXT_QUESTION_TYPE)}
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
  <a class="button secondary" href="/">{t('common.back')}</a>
</div>

<style>
  .done { color: var(--ok); }
  ul { padding-left: 1.2rem; margin: 0; }
</style>
