<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { api, serverUrl, type AnswerOutcome, type ApiOutput, type GameDetail, type Question } from '$lib/api';
  import { session } from '$lib/session.svelte';
  import { REPORT_REASON_KEYS, categoryName, reportReason as reasonLabel, t } from '$lib/i18n.svelte';

  const id = $derived(page.params.id ?? '');

  let detail = $state<GameDetail | null>(null);
  let question = $state<Question | null>(null);
  let feedback = $state<{ choice: number | null; correct: boolean; correctIndex: number; timedOut: boolean } | null>(null);
  let timeLeft = $state(0);
  let error = $state('');
  let busy = $state(false);
  let copied = $state(false);

  /** Fragen abgeschlossener Runden, ohne Zeitdruck meldbar/korrigierbar. */
  type ReviewQ = ApiOutput<'GET', '/games/:id/rounds/:round/review'>['questions'][number];
  let reviews = $state<Record<number, ReviewQ[]>>({});
  let openRound = $state<number | null>(null);
  let reportReason = $state<Record<string, string>>({});
  let reportState = $state<Record<string, 'sent' | 'locked'>>({});

  /**
   * Erst wenn der Spieler seinen Zug selbst startet (oder in dieser Sitzung schon mitten im Zug ist),
   * wird eine Frage geladen. Sonst würde z. B. das Nachladen im Hintergrund den Zeitgeber starten.
   */
  let turnStarted = $state(false);

  /** Kurze Einblendung der Kategorie vor der ersten Frage einer Runde. */
  let intro = $state<string | null>(null);

  let countdown: ReturnType<typeof setInterval> | undefined;
  let pollTimer: ReturnType<typeof setInterval> | undefined;

  const view = $derived(detail?.view ?? null);
  const mySlot = $derived(view?.mySlot ?? 0);
  const turn = $derived(view?.turn ?? null);
  const myTurn = $derived(!!turn && turn.slot === mySlot);
  const catName = (cid: string | null) => categoryName(cid, (cid && detail?.categories[cid]) || '');
  const inviteLink = $derived(
    detail?.inviteCode ? `${serverUrl() || location.origin}/join/${detail.inviteCode}` : '',
  );

  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : t('common.error'));

  async function load() {
    try {
      detail = await api('GET', '/games/:id', { params: { id } });
      error = '';
      await syncQuestion();
    } catch (e) {
      fail(e);
    }
  }

  /** Lädt die Frage, wenn der Spieler gerade eine beantworten muss. */
  async function syncQuestion() {
    const t = detail?.view?.turn;
    const mine = detail?.status === 'active' && t && t.slot === detail.view!.mySlot && t.action === 'answer';
    if (!mine) {
      turnStarted = false;
      question = null;
      stopCountdown();
      return;
    }
    if (!turnStarted || question || feedback || intro) return;
    try {
      const round = detail!.view!.rounds[t.roundIndex];
      // Vor der ersten Frage der Runde: Kategorie ankündigen. Der Zeitgeber startet erst danach auf dem Server.
      if (round && round.myAnswers.length === 0 && round.categoryId) {
        intro = round.categoryId;
        await new Promise((r) => setTimeout(r, reducedMotion() ? 600 : 1900));
        intro = null;
      }
      question = await api('GET', '/games/:id/question', { params: { id } });
      startCountdown(question.secondsLeft);
    } catch (e) {
      fail(e);
    }
  }

  function startCountdown(seconds: number) {
    stopCountdown();
    const deadline = Date.now() + seconds * 1000;
    timeLeft = seconds;
    countdown = setInterval(() => {
      timeLeft = Math.max(0, (deadline - Date.now()) / 1000);
      if (timeLeft <= 0) {
        stopCountdown();
        void answer(null);
      }
    }, 100);
  }

  function stopCountdown() {
    clearInterval(countdown);
    countdown = undefined;
  }

  async function answer(choice: number | null) {
    if (!question || busy || feedback) return;
    busy = true;
    stopCountdown();
    try {
      const out = await api('POST', '/games/:id/answer', { params: { id }, body: { choice } });
      feedback = { choice, correct: out.correct, correctIndex: out.correctIndex, timedOut: out.timedOut };
      detail = out.game;
      setTimeout(async () => {
        feedback = null;
        question = null;
        busy = false;
        await syncQuestion();
      }, 1500);
    } catch (e) {
      fail(e);
      busy = false;
      await load();
    }
  }

  async function startTurn() {
    turnStarted = true;
    await syncQuestion();
  }

  async function chooseCategory(categoryId: string) {
    busy = true;
    try {
      detail = await api('POST', '/games/:id/category', { params: { id }, body: { categoryId } });
      turnStarted = true;
      await syncQuestion();
    } catch (e) {
      fail(e);
    }
    busy = false;
  }

  async function forfeit() {
    if (!confirm(t('game.confirmForfeit'))) return;
    try {
      detail = await api('POST', '/games/:id/forfeit', { params: { id } });
    } catch (e) {
      fail(e);
    }
  }

  async function cancelInvite() {
    try {
      await api('DELETE', '/games/:id', { params: { id } });
      await goto('/');
    } catch (e) {
      fail(e);
    }
  }

  async function share() {
    const text = t('game.shareText');
    if (navigator.share) {
      try {
        await navigator.share({ title: 'OpenQuiz', text, url: inviteLink });
        return;
      } catch {
        /* abgebrochen: Link wird kopiert */
      }
    }
    await navigator.clipboard?.writeText(inviteLink);
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }

  async function toggleRound(i: number) {
    if (openRound === i) {
      openRound = null;
      return;
    }
    openRound = i;
    if (reviews[i]) return;
    try {
      const res = await api('GET', '/games/:id/rounds/:round/review', { params: { id, round: i } });
      reviews = { ...reviews, [i]: res.questions };
    } catch (e) {
      fail(e);
      openRound = null;
    }
  }

  async function report(q: ReviewQ) {
    try {
      const res = await api('POST', '/questions/:id/report', { params: { id: q.questionId }, body: { reason: reportReason[q.questionId] ?? 'wrong_answer' } });
      reportState = { ...reportState, [q.questionId]: res.locked ? 'locked' : 'sent' };
    } catch (e) {
      fail(e);
    }
  }

  function suggestCorrection(q: ReviewQ) {
    sessionStorage.setItem(
      'oq_correction',
      JSON.stringify({
        questionId: q.questionId,
        categoryId: q.categoryId,
        content: { text: q.text, answers: q.answers, correctIndex: q.correctIndex, difficulty: 'medium', source: null },
      }),
    );
    void goto('/contribute');
  }

  async function rematch() {
    try {
      const g = await api('POST', '/games');
      await goto(`/game/${g.gameId}`);
    } catch (e) {
      fail(e);
    }
  }

  onMount(() => {
    (async () => {
      try {
        await session.ensure();
      } catch {
        /* Fehler erscheint beim Laden */
      }
      await load();
    })();
    // Wartet man auf den Gegner oder eine Einladung, regelmäßig nachsehen.
    pollTimer = setInterval(() => {
      if (!detail || detail.status === 'finished' || detail.status === 'forfeited') return;
      if (detail.status === 'waiting' || !myTurn) void load();
    }, 4000);
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopCountdown();
      clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  });

  // Im Tab-Titel anzeigen, dass man dran ist (hilft, wenn das Fenster im Hintergrund liegt).
  $effect(() => {
    const waiting = myTurn && detail?.status === 'active' && !turnStarted && !question;
    document.title = waiting ? t('game.yourTurnTitle') : 'OpenQuiz';
  });

  const result = $derived.by(() => {
    if (!view || !(detail?.status === 'finished' || detail?.status === 'forfeited')) return null;
    if (view.winner === 'draw') return { text: t('game.draw'), cls: '' };
    return view.winner === mySlot ? { text: t('game.won'), cls: 'pill-ok' } : { text: t('game.lost'), cls: 'pill-bad' };
  });
  const opponentName = $derived(detail?.opponent?.nickname ?? (detail?.status === 'waiting' ? '…' : t('common.deletedPlayer')));
</script>

{#snippet roundCells(r: NonNullable<typeof view>['rounds'][number], i: number, reviewable: boolean)}
  <span class="muted">{i + 1}</span>
  <span class="cname">
    {r.categoryId ? catName(r.categoryId) : '–'}
    {#if reviewable}<span class="chev" aria-hidden="true">›</span>{/if}
  </span>
  <span class="marks" aria-label={t('game.yourAnswers')}>
    {#each [0, 1, 2] as n (n)}{@const a = r.myAnswers[n]}<span class={a ? (a.correct ? 'pill-ok' : 'pill-bad') : 'muted'}>{a ? (a.correct ? '●' : '✕') : '○'}</span>{/each}
  </span>
  <span class="marks" aria-label={t('game.opponentAnswers')}>
    {#each [0, 1, 2] as n (n)}{@const a = r.opponentAnswers?.[n]}<span class={a ? (a.correct ? 'pill-ok' : 'pill-bad') : 'muted'}>{a ? (a.correct ? '●' : '✕') : '○'}</span>{/each}
  </span>
{/snippet}

{#if !detail}
  {#if error}<div class="card stack"><p class="error">{error}</p><a href="/">{t('common.home')}</a></div>{:else}<p class="muted">{t('common.loading')}</p>{/if}
{:else if detail.status === 'waiting'}
  <div class="card stack">
    <h1>{t('game.shareInvite')}</h1>
    <p class="muted">{t('game.shareInviteText')}</p>
    <input readonly value={inviteLink} aria-label={t('game.inviteLink')} onfocus={(e) => e.currentTarget.select()} />
    <button onclick={share}>{copied ? t('game.linkCopied') : t('game.share')}</button>
    <button class="danger" onclick={cancelInvite}>{t('game.withdrawInvite')}</button>
  </div>
{:else if view}
  <div class="stack">
    <div class="card row between">
      <div>
        <div class="muted">{session.account?.nickname ?? t('game.you')}</div>
        <div class="big">{view.scores[mySlot]}</div>
      </div>
      <div class="muted">
        {#if detail.mode === 'random'}{t('common.randomOpponent')}{:else}{t('game.friendGame')}{/if}
      </div>
      <div style="text-align:right">
        <div class="muted">{opponentName}</div>
        <div class="big">{view.scores[mySlot === 0 ? 1 : 0]}</div>
      </div>
    </div>

    {#if result}
      <div class="card stack">
        <h1 class={result.cls}>{result.text}</h1>
        {#if detail.status === 'forfeited'}<p class="muted">{t('game.forfeited')}</p>{/if}
        {#if detail.eloChange !== null}
          <p>Elo: <strong>{detail.eloChange >= 0 ? '+' : ''}{detail.eloChange}</strong></p>
        {/if}
        <div class="row wrap">
          {#if detail.mode === 'friend'}<button onclick={rematch}>{t('game.rematch')}</button>{/if}
          <a class="button secondary" href="/">{t('common.home')}</a>
        </div>
      </div>
    {:else if myTurn && turn?.action === 'choose_category'}
      <div class="card stack">
        <h2>{t('game.chooseCategory', { n: turn.roundIndex + 1 })}</h2>
        {#each view.rounds[turn.roundIndex]?.categoryChoices ?? [] as cid (cid)}
          <button class="secondary cat" disabled={busy} onclick={() => chooseCategory(cid)}>{catName(cid)}</button>
        {/each}
      </div>
    {:else if myTurn && question}
      <div class="card stack">
        <div class="row between muted">
          <span>{catName(question.categoryId)} · {t('game.questionOf', { n: question.questionIndex + 1, total: question.totalQuestions })}</span>
          <span aria-live="off">{Math.ceil(timeLeft)} s</span>
        </div>
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax={question.secondsLimit} aria-valuenow={Math.ceil(timeLeft)}>
          <div class="fill" class:low={timeLeft < 5} style="width: {(timeLeft / question.secondsLimit) * 100}%"></div>
        </div>
        <h2>{question.text}</h2>
        <div class="stack" aria-live="polite">
          {#each question.answers as text, i (i)}
            <button
              class="answer"
              class:ok={feedback && i === feedback.correctIndex}
              class:bad={feedback && i === feedback.choice && !feedback.correct}
              disabled={busy || !!feedback}
              onclick={() => answer(i)}>{text}</button>
          {/each}
          {#if feedback}
            <p class={feedback.correct ? 'pill-ok' : 'pill-bad'}>
              {feedback.correct ? t('game.correct') : feedback.timedOut ? t('game.timeUp') : t('game.wrong')}
            </p>
          {/if}
        </div>
      </div>
    {:else if myTurn && intro}
      <div class="intro card" role="status" aria-live="polite">
        <div class="intro-ring"></div>
        <div class="intro-label">{t('game.round', { n: (turn?.roundIndex ?? 0) + 1 })}</div>
        <div class="intro-name">{catName(intro)}</div>
      </div>
    {:else if myTurn && turn?.action === 'answer' && !turnStarted}
      <div class="card stack ready">
        <h2>{t('game.yourTurnAgain')}</h2>
        <p class="muted">
          {#if view.rounds[turn.roundIndex]?.myAnswers.length}
            {t('game.continueRound', { n: (view.rounds[turn.roundIndex]?.myAnswers.length ?? 0) + 1 })}
          {:else}
            {t('game.opponentPlayed', { name: opponentName, n: turn.roundIndex + 1, category: catName(view.rounds[turn.roundIndex]?.categoryId ?? null) })}
          {/if}
          {t('game.timeInfo')}
        </p>
        <button onclick={startTurn}>{t('game.startTurn')}</button>
      </div>
    {:else if myTurn}
      <p class="muted">{t('game.loadingQuestion')}</p>
    {:else}
      <div class="card stack">
        <h2>{t('game.opponentsTurn', { name: opponentName })}</h2>
        <p class="muted">{t('game.notifyLater')}</p>
        <a class="button secondary" href="/">{t('common.home')}</a>
      </div>
    {/if}

    <div class="card stack">
      <h2>{t('game.rounds')}</h2>
      <div class="rounds">
        {#each view.rounds as r, i (i)}
          {@const current = turn?.roundIndex === i && detail.status === 'active'}
          {#if r.myAnswers.length >= 3}
            <button
              class="round clickable"
              class:current
              class:open={openRound === i}
              aria-expanded={openRound === i}
              aria-label={t('game.roundReview', { n: i + 1, category: catName(r.categoryId) })}
              onclick={() => toggleRound(i)}>
              {@render roundCells(r, i, true)}
            </button>
            {#if openRound === i}
              <div class="review">
                {#each reviews[i] ?? [] as q, qi (q.questionId)}
                  <div class="rq">
                    <p class="qtext"><span class="muted">{qi + 1}.</span> {q.text}</p>
                    <ul class="ans">
                      {#each q.answers as text, n (n)}
                        <li class:ok={n === q.correctIndex} class:bad={n === q.myChoice && !q.correct}>
                          {text}{#if n === q.correctIndex}&nbsp;✓{/if}{#if n === q.myChoice}&nbsp;<span class="muted">{t('game.yourChoice')}</span>{/if}
                        </li>
                      {/each}
                    </ul>
                    {#if q.myChoice === null}<p class="muted small">{t('game.timeUp')}</p>{/if}
                    {#if reportState[q.questionId]}
                      <p class="pill-ok small">{t('game.thanksReport')}{reportState[q.questionId] === 'locked' ? t('game.underReview') : ''}</p>
                    {:else}
                      <div class="actions">
                        <select bind:value={reportReason[q.questionId]} aria-label={t('game.reportReason')}>
                          {#each REPORT_REASON_KEYS as k (k)}<option value={k} selected={k === 'wrong_answer'}>{reasonLabel(k)}</option>{/each}
                        </select>
                        <button class="mini" onclick={() => report(q)}>{t('game.report')}</button>
                        {#if session.role !== 'player'}<button class="mini" onclick={() => suggestCorrection(q)}>{t('game.correct.suggest')}</button>{/if}
                      </div>
                    {/if}
                  </div>
                {/each}
              </div>
            {/if}
          {:else}
            <div class="round" class:current>{@render roundCells(r, i, false)}</div>
          {/if}
        {/each}
      </div>
      {#if detail.status === 'active'}<button class="danger" onclick={forfeit}>{t('game.forfeit')}</button>{/if}
    </div>
    {#if error}<p class="error">{error}</p>{/if}
  </div>
{/if}

<style>
  select { font: inherit; padding: 0.7rem; border-radius: 12px; border: 1px solid var(--border); background: var(--bg); color: var(--text); flex: 1; min-width: 0; }
  .big { font-size: 2rem; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
  .cat, .answer { text-align: left; }
  .answer { background: var(--card); color: var(--text); border-color: var(--border); }
  .answer.ok { background: var(--ok-bg); border-color: var(--ok); color: var(--text); }
  .answer.bad { background: var(--bad-bg); border-color: var(--bad); color: var(--text); }
  .bar { height: 8px; border-radius: 99px; background: var(--border); overflow: hidden; }
  .fill { height: 100%; background: var(--primary); transition: width 0.1s linear; }
  .fill.low { background: var(--bad); }
  .rounds { display: grid; gap: 0.35rem; }
  .round { display: grid; grid-template-columns: 1.25rem 1fr auto auto; gap: 0.75rem; align-items: center; padding: 0.25rem 0.5rem; border-radius: 8px; }
  .round.current { background: var(--bg); }
  .marks { letter-spacing: 0.15rem; font-size: 0.9rem; }
  .cname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  button.round { font: inherit; font-weight: 400; width: 100%; text-align: left; background: transparent; color: var(--text); border: 0; border-radius: 8px; padding: 0.25rem 0.5rem; cursor: pointer; }
  button.round:hover, button.round.open { background: var(--bg); }
  .chev { display: inline-block; margin-left: 0.25rem; color: var(--muted); transition: transform 0.15s ease; }
  .open .chev { transform: rotate(90deg); }
  .review { display: grid; gap: 0.5rem; margin: 0 0 0.5rem 1.75rem; padding-left: 0.75rem; border-left: 2px solid var(--border); }
  .rq { display: grid; gap: 0.35rem; padding: 0.25rem 0; font-size: 0.9rem; }
  .qtext { margin: 0; font-weight: 600; }
  .small { margin: 0; font-size: 0.85rem; }
  .ans { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 0.25rem; }
  .ans li { padding: 0.25rem 0.45rem; border-radius: 6px; border: 1px solid var(--border); font-size: 0.85rem; }
  .ans li.ok { background: var(--ok-bg); border-color: var(--ok); }
  .ans li.bad { background: var(--bad-bg); border-color: var(--bad); }
  .actions { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
  .actions select { flex: 1 1 9rem; padding: 0.35rem 0.5rem; border-radius: 8px; font-size: 0.85rem; }
  button.mini { background: transparent; color: var(--primary); border: 1px solid var(--border); border-radius: 8px; padding: 0.35rem 0.7rem; font-size: 0.85rem; }

  /* Ankündigung der Kategorie vor der ersten Frage einer Runde */
  .intro { position: relative; display: grid; place-items: center; min-height: 14rem; overflow: hidden; text-align: center; animation: intro-in 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.2) both; }
  .intro-ring { position: absolute; width: 6rem; height: 6rem; border-radius: 50%; border: 4px solid var(--primary); opacity: 0; animation: intro-ring 1.6s ease-out 0.15s both; }
  .intro-label { color: var(--muted, #667); font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; font-size: 0.85rem; animation: intro-up 0.5s ease-out 0.2s both; }
  .intro-name { font-size: 2rem; font-weight: 800; color: var(--primary); animation: intro-pop 0.7s cubic-bezier(0.2, 1.4, 0.4, 1) 0.35s both; }
  @keyframes intro-in { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: none; } }
  @keyframes intro-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
  @keyframes intro-pop { from { opacity: 0; transform: scale(0.4) rotate(-6deg); } to { opacity: 1; transform: none; } }
  @keyframes intro-ring { 0% { opacity: 0.8; transform: scale(0.3); } 100% { opacity: 0; transform: scale(3.2); } }
  @media (prefers-reduced-motion: reduce) {
    .intro, .intro-ring, .intro-label, .intro-name { animation: none; }
    .intro-ring { display: none; }
  }
</style>
