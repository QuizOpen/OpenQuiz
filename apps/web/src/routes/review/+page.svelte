<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { api, imageUrl, type ApiOutput } from '#lib/api.ts';
  import { session } from '#lib/session.svelte.ts';
  import StatsLine from '#lib/StatsLine.svelte';
  import QuestionView from '#lib/QuestionView.svelte';
  import { reviewTasks } from '#lib/review-tasks.svelte.ts';
  import { categoryName, i18n, reportReason, t } from '#lib/i18n.svelte.ts';
  import { claudePrompt } from '#lib/review-export.ts';
  import { copyText } from '#lib/clipboard.ts';

  type Queue = ApiOutput<'GET', '/review/queue'>;
  type Item = Queue['contributions'][number];
  type Reported = Queue['reportedQuestions'][number];

  let items = $state<Item[]>([]);
  let reported = $state<Reported[]>([]);
  let own = $state<Queue['own']>([]);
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
      own = q.own;
      void reviewTasks.refresh();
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
    if (decision === 'reject' && !confirm(t('review.confirmReject'))) return;
    try {
      await api('POST', '/review/contributions/:id', { params: { id }, body: { decision, note: notes[id] || undefined } });
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  async function release(q: Reported) {
    if (!confirm(t(q.locked ? 'review.confirmUnlock' : 'review.confirmDismiss'))) return;
    try {
      await api('POST', '/review/questions/:id/release', { params: { id: q.questionId } });
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : t('common.error');
    }
  }

  async function copyForClaude(key: string, questions: Reported[]) {
    if (await copyText(claudePrompt(t('review.claudePrompt'), questions, (file) => new URL(imageUrl(file), location.href).href))) {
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
              <div><h3>{t('review.before')}</h3><QuestionView content={it.current} /><StatsLine stats={it.stats} /></div>
              <div><h3>{t('review.proposal')}</h3><QuestionView content={it.proposed} other={it.current} /></div>
            </div>
          {:else}
            <QuestionView content={it.proposed} />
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

    {#if own.length}
      <section class="stack">
        <h2>{t('review.own', { n: own.length })}</h2>
        {#each own as it (it.id)}
          <div class="card stack">
            <div class="muted">{it.kind === 'correction' ? t('contrib.kind.correction') : t('contrib.kind.new')} · {categoryName(it.categoryId)} · {it.language.toUpperCase()}</div>
            {#if it.current}
              <div class="cols">
                <div><h3>{t('review.before')}</h3><QuestionView content={it.current} /></div>
                <div><h3>{t('review.proposal')}</h3><QuestionView content={it.proposed} other={it.current} /></div>
              </div>
            {:else}
              <QuestionView content={it.proposed} />
            {/if}
            <p class="muted">
              {t('review.ownWaiting')}
              {#if it.kind === 'correction' && session.can('manage_questions')}<a href="/admin?only=correction">{t('review.ownCorrectionAdmin')}</a>{/if}
            </p>
          </div>
        {/each}
      </section>
    {/if}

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
                  {#if r.comment}<div class="comment">{r.comment}</div>{/if}
                </li>
              {/each}
            </ul>
          {:else}
            <div class="muted">{q.reports.map((r) => `${reportReason(r.reason)} ×${r.count}`).join(', ')}</div>
            {#each q.comments as c, i (i)}
              <div class="muted">{reportReason(c.reason)}:<div class="comment">{c.text}</div></div>
            {/each}
          {/if}
          <QuestionView content={q.content} />
          <!-- Reihenfolge-Fragen haben keine Verteilung je Antwort. -->
          <StatsLine stats={q.stats} answers={q.content.values ? undefined : q.content.answers} correctIndex={q.content.correctIndex} />
          <p class="muted">
            {#if q.locked}{t('review.lockedHint')}
            {:else}{t('review.openHint')}{/if}
            {t('review.otherwise')}
          </p>
          {#if q.pendingCorrections}<p class="pill-ok">{t('review.pendingCorrections', { n: q.pendingCorrections })}</p>{/if}
          {#if q.ownCorrectionPending}
            <p class="muted">
              {t('review.ownCorrectionPending')}
              {#if session.can('manage_questions')}<a href="/admin?only=correction">{t('review.ownCorrectionAdmin')}</a>{/if}
            </p>
          {/if}
          <div class="row wrap">
            <button onclick={() => release(q)}>{q.locked ? t('review.unlock') : t('review.dismiss')}</button>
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
  .reporters { margin: 0; padding-left: 1.2rem; }
  .comment { color: var(--text); border-left: 2px solid var(--border); padding-left: 0.5rem; white-space: pre-wrap; overflow-wrap: anywhere; }
  h3 { font-size: 0.95rem; margin: 0; }
  .tag { font-size: 0.8rem; font-weight: 700; padding: 0.15rem 0.5rem; border-radius: 999px; background: var(--border); }
  .tag.locked { background: var(--bad-bg); color: var(--bad); }
</style>
