<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { api, type ApiOutput, type QuestionContent } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import StatsLine from '#lib/StatsLine.svelte';
  import { categoryName, i18n, reportReason, t } from '#lib/i18n.svelte.ts';
  import { claudePrompt } from '#lib/review-export.ts';
  import { copyText } from '#lib/clipboard.ts';

  type Queue = ApiOutput<'GET', '/review/queue'>;
  type Item = Queue['contributions'][number];
  type Reported = Queue['reportedQuestions'][number];

  let items = $state<Item[]>([]);
  let reported = $state<Reported[]>([]);
  let notes = $state<Record<string, string>>({});
  let error = $state('');
  let loading = $state(true);
  /** Welcher Kopierknopf zuletzt Erfolg hatte: die Frage-ID oder `all`. */
  let copied = $state('');
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;

  async function load() {
    try {
      const q = await api('GET', '/review/queue');
      items = q.contributions;
      reported = q.reportedQuestions;
      error = '';
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
    loading = false;
  }

  onMount(async () => {
    await session.ensure().catch(() => {});
    await load();
  });

  async function decide(id: string, decision: 'accept' | 'reject') {
    try {
      await api('POST', '/review/contributions/:id', { params: { id }, body: { decision, note: notes[id] || undefined } });
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  async function release(questionId: string) {
    try {
      await api('POST', '/review/questions/:id/release', { params: { id: questionId } });
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  async function copyForClaude(key: string, questions: Reported[]) {
    if (await copyText(claudePrompt(t('review.claudePrompt'), questions))) {
      copied = key;
      error = '';
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => (copied = ''), 2000);
    } else {
      error = t('review.copyFailed');
    }
  }

  /** Öffnet die Korrektur-Maske mit dem aktuellen Text; ein anderer Reviewer gibt den Vorschlag frei. */
  function correct(q: Reported) {
    sessionStorage.setItem('oq_correction', JSON.stringify({ questionId: q.questionId, categoryId: q.categoryId, content: q.content }));
    void goto('/contribute');
  }
</script>

{#snippet content(c: QuestionContent, other?: QuestionContent | null)}
  <div class="stack q">
    <div class:changed={other && other.text !== c.text}>{c.text}</div>
    <ol type="A">
      {#each c.answers as a, i (i)}
        <li class:correct={i === c.correctIndex} class:changed={other && other.answers[i] !== a}>{a}{#if i === c.correctIndex} ✓{/if}</li>
      {/each}
    </ol>
    {#if c.source}<div class="muted">{t('review.source', { source: c.source })}</div>{/if}
  </div>
{/snippet}

<div class="stack">
  <h1>Review</h1>
  {#if error}<p class="error">{error}</p>{/if}
  {#if loading}<p class="muted">{t('common.loading')}</p>{:else}
    <section class="stack">
      <h2>{t('review.contributions', { n: items.length })}</h2>
      {#each items as it (it.id)}
        <div class="card stack">
          <div class="muted">{t('review.by', { kind: it.kind === 'correction' ? t('contrib.kind.correction') : t('contrib.kind.new'), name: it.author.nickname })} · {categoryName(it.categoryId)} · {it.language.toUpperCase()}</div>
          {#if it.current}
            <div class="cols">
              <div><h3>{t('review.before')}</h3>{@render content(it.current)}<StatsLine stats={it.stats} /></div>
              <div><h3>{t('review.proposal')}</h3>{@render content(it.proposed, it.current)}</div>
            </div>
          {:else}
            {@render content(it.proposed)}
          {/if}
          <input placeholder={t('review.notePlaceholder')} maxlength="500" bind:value={notes[it.id]} />
          <div class="row">
            <button onclick={() => decide(it.id, 'accept')}>{t('review.accept')}</button>
            <button class="danger" onclick={() => decide(it.id, 'reject')}>{t('review.reject')}</button>
          </div>
        </div>
      {:else}
        <p class="muted">{t('review.noContributions')}</p>
      {/each}
    </section>

    <section class="stack">
      <h2>{t('review.reported', { n: reported.length })}</h2>
      {#if reported.length > 1}
        <button class="secondary" onclick={() => copyForClaude('all', reported)}>
          {copied === 'all' ? t('review.copied') : t('review.copyAll', { n: reported.length })}
        </button>
      {/if}
      {#each reported as q (q.questionId)}
        <div class="card stack">
          <div class="row between wrap">
            <span class={q.locked ? 'tag locked' : 'tag'}>{q.locked ? t('review.locked') : t('review.stillInGame')}</span>
            <span class="muted">{categoryName(q.categoryId)} · {q.language.toUpperCase()} · {t('review.reports', { n: q.reportCount })} · {t('review.weight', { n: q.weight })}</span>
          </div>
          {#if q.reporters}
            <ul class="muted reporters">
              {#each q.reporters as r, i (i)}
                <li>
                  {reportReason(r.reason)}: <strong>{r.nickname}</strong>
                  ({r.isGuest ? t('review.guest', { n: r.gamesPlayed }) : t('review.registered')}) ·
                  {new Date(r.reportedAt).toLocaleDateString(i18n.lang)} · {t('review.weight', { n: r.weight })}
                </li>
              {/each}
            </ul>
          {:else}
            <div class="muted">{q.reports.map((r) => `${reportReason(r.reason)} ×${r.count}`).join(', ')}</div>
          {/if}
          {@render content(q.content)}
          <StatsLine stats={q.stats} answers={q.content.answers} correctIndex={q.content.correctIndex} />
          <p class="muted">
            {#if q.locked}{t('review.lockedHint')}
            {:else}{t('review.openHint')}{/if}
            {t('review.otherwise')}
          </p>
          {#if q.pendingCorrections}<p class="pill-ok">{t('review.pendingCorrections', { n: q.pendingCorrections })}</p>{/if}
          {#if q.ownCorrectionPending}<p class="muted">{t('review.ownCorrectionPending')}</p>{/if}
          <div class="row wrap">
            <button onclick={() => release(q.questionId)}>{q.locked ? t('review.unlock') : t('review.dismiss')}</button>
            <button class="secondary" disabled={q.ownCorrectionPending} onclick={() => correct(q)}>{t('review.correct')}</button>
            <button class="secondary" onclick={() => copyForClaude(q.questionId, [q])}>
              {copied === q.questionId ? t('review.copied') : t('review.copy')}
            </button>
          </div>
        </div>
      {:else}
        <p class="muted">{t('review.noReported')}</p>
      {/each}
    </section>
  {/if}
  <a class="button secondary" href="/">{t('common.back')}</a>
</div>

<style>
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  @media (max-width: 520px) { .cols { grid-template-columns: 1fr; } }
  ol { margin: 0; padding-left: 1.4rem; }
  .reporters { margin: 0; padding-left: 1.2rem; }
  .correct { font-weight: 700; }
  .changed { background: var(--ok-bg); border-radius: 4px; }
  h3 { font-size: 0.95rem; margin: 0; }
  .tag { font-size: 0.8rem; font-weight: 700; padding: 0.15rem 0.5rem; border-radius: 999px; background: var(--border); }
  .tag.locked { background: var(--bad-bg); color: var(--bad); }
</style>
