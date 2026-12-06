<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { REPORT_REASONS, api, serverUrl, type AnswerOutcome, type GameDetail, type Question } from '$lib/api';
  import { session } from '$lib/session.svelte';

  const id = $derived(page.params.id ?? '');

  let detail = $state<GameDetail | null>(null);
  let question = $state<Question | null>(null);
  let feedback = $state<{ choice: number | null; correct: boolean; correctIndex: number; timedOut: boolean } | null>(null);
  let timeLeft = $state(0);
  let error = $state('');
  let busy = $state(false);
  let copied = $state(false);

  /** Zuletzt beantwortete Frage: kann gemeldet oder (als Autor) korrigiert werden. */
  let last = $state<{ question: Question; correctIndex: number } | null>(null);
  let reportReason = $state('wrong_answer');
  let reportState = $state<'idle' | 'sent' | 'locked'>('idle');

  let countdown: ReturnType<typeof setInterval> | undefined;
  let pollTimer: ReturnType<typeof setInterval> | undefined;

  const view = $derived(detail?.view ?? null);
  const mySlot = $derived(view?.mySlot ?? 0);
  const turn = $derived(view?.turn ?? null);
  const myTurn = $derived(!!turn && turn.slot === mySlot);
  const catName = (cid: string | null) => (cid && detail?.categories[cid]) || '';
  const inviteLink = $derived(
    detail?.inviteCode ? `${serverUrl() || location.origin}/join/${detail.inviteCode}` : '',
  );

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : 'Fehler');

  async function load() {
    try {
      detail = await api<GameDetail>('GET', `/games/${id}`);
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
      question = null;
      stopCountdown();
      return;
    }
    if (question || feedback) return;
    try {
      question = await api<Question>('GET', `/games/${id}/question`);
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
      const out = await api<AnswerOutcome>('POST', `/games/${id}/answer`, { choice });
      feedback = { choice, correct: out.correct, correctIndex: out.correctIndex, timedOut: out.timedOut };
      last = { question, correctIndex: out.correctIndex };
      reportState = 'idle';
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

  async function chooseCategory(categoryId: string) {
    busy = true;
    try {
      detail = await api<GameDetail>('POST', `/games/${id}/category`, { categoryId });
      await syncQuestion();
    } catch (e) {
      fail(e);
    }
    busy = false;
  }

  async function forfeit() {
    if (!confirm('Partie wirklich aufgeben? Sie zählt als verloren.')) return;
    try {
      detail = await api<GameDetail>('POST', `/games/${id}/forfeit`);
    } catch (e) {
      fail(e);
    }
  }

  async function cancelInvite() {
    try {
      await api('DELETE', `/games/${id}`);
      await goto('/');
    } catch (e) {
      fail(e);
    }
  }

  async function share() {
    const text = 'Ich fordere dich bei OpenQuiz heraus!';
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

  async function report() {
    if (!last) return;
    try {
      const res = await api<{ locked: boolean }>('POST', `/questions/${last.question.questionId}/report`, { reason: reportReason });
      reportState = res.locked ? 'locked' : 'sent';
    } catch (e) {
      fail(e);
    }
  }

  function suggestCorrection() {
    if (!last) return;
    const q = last.question;
    sessionStorage.setItem(
      'oq_correction',
      JSON.stringify({
        questionId: q.questionId,
        categoryId: q.categoryId,
        content: { text: q.text, answers: q.answers, correctIndex: last.correctIndex, difficulty: 'medium', source: null },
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

  const result = $derived.by(() => {
    if (!view || !(detail?.status === 'finished' || detail?.status === 'forfeited')) return null;
    if (view.winner === 'draw') return { text: 'Unentschieden', cls: '' };
    return view.winner === mySlot ? { text: 'Gewonnen! 🎉', cls: 'pill-ok' } : { text: 'Verloren', cls: 'pill-bad' };
  });
  const opponentName = $derived(detail?.opponent?.nickname ?? (detail?.status === 'waiting' ? '…' : 'Gelöschter Spieler'));
</script>

{#if !detail}
  {#if error}<div class="card stack"><p class="error">{error}</p><a href="/">Zur Startseite</a></div>{:else}<p class="muted">Lade …</p>{/if}
{:else if detail.status === 'waiting'}
  <div class="card stack">
    <h1>Einladung teilen</h1>
    <p class="muted">Schicke diesen Link an deinen Freund. Sobald er ihn öffnet, startet die Partie – ganz ohne Konto.</p>
    <input readonly value={inviteLink} aria-label="Einladungslink" onfocus={(e) => e.currentTarget.select()} />
    <button onclick={share}>{copied ? 'Link kopiert ✓' : 'Teilen'}</button>
    <button class="danger" onclick={cancelInvite}>Einladung zurückziehen</button>
  </div>
{:else if view}
  <div class="stack">
    <div class="card row between">
      <div>
        <div class="muted">{session.account?.nickname ?? 'Du'}</div>
        <div class="big">{view.scores[mySlot]}</div>
      </div>
      <div class="muted">
        {#if detail.mode === 'random'}Zufallsgegner{:else}Freundespartie{/if}
      </div>
      <div style="text-align:right">
        <div class="muted">{opponentName}</div>
        <div class="big">{view.scores[mySlot === 0 ? 1 : 0]}</div>
      </div>
    </div>

    {#if result}
      <div class="card stack">
        <h1 class={result.cls}>{result.text}</h1>
        {#if detail.status === 'forfeited'}<p class="muted">Die Partie wurde aufgegeben oder ist verfallen.</p>{/if}
        {#if detail.eloChange !== null}
          <p>Elo: <strong>{detail.eloChange >= 0 ? '+' : ''}{detail.eloChange}</strong></p>
        {/if}
        <div class="row wrap">
          {#if detail.mode === 'friend'}<button onclick={rematch}>Neue Herausforderung</button>{/if}
          <a class="button secondary" href="/">Zur Startseite</a>
        </div>
      </div>
    {:else if myTurn && turn?.action === 'choose_category'}
      <div class="card stack">
        <h2>Runde {turn.roundIndex + 1}: Wähle eine Kategorie</h2>
        {#each view.rounds[turn.roundIndex]?.categoryChoices ?? [] as cid (cid)}
          <button class="secondary cat" disabled={busy} onclick={() => chooseCategory(cid)}>{catName(cid)}</button>
        {/each}
      </div>
    {:else if myTurn && question}
      <div class="card stack">
        <div class="row between muted">
          <span>{catName(question.categoryId)} · Frage {question.questionIndex + 1}/{question.totalQuestions}</span>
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
              {feedback.correct ? 'Richtig!' : feedback.timedOut ? 'Zeit abgelaufen' : 'Leider falsch'}
            </p>
          {/if}
        </div>
      </div>
    {:else if myTurn}
      <p class="muted">Lade Frage …</p>
    {:else}
      <div class="card stack">
        <h2>{opponentName} ist dran</h2>
        <p class="muted">Wir sagen dir Bescheid, sobald du wieder spielen kannst. Du kannst die App schließen.</p>
        <a class="button secondary" href="/">Zur Startseite</a>
      </div>
    {/if}

    {#if last}
      <details class="card">
        <summary>Letzte Frage melden oder korrigieren</summary>
        <div class="stack" style="margin-top: .75rem">
          <p class="muted">„{last.question.text}"</p>
          {#if reportState === 'idle'}
            <div class="row wrap">
              <select bind:value={reportReason} aria-label="Grund">
                {#each Object.entries(REPORT_REASONS) as [k, v] (k)}<option value={k}>{v}</option>{/each}
              </select>
              <button class="secondary" onclick={report}>Melden</button>
            </div>
          {:else}
            <p class="pill-ok">Danke für den Hinweis!{reportState === 'locked' ? ' Die Frage wird geprüft.' : ''}</p>
          {/if}
          {#if session.role !== 'player'}<button class="secondary" onclick={suggestCorrection}>Korrektur vorschlagen</button>{/if}
        </div>
      </details>
    {/if}

    <div class="card stack">
      <h2>Runden</h2>
      <div class="rounds">
        {#each view.rounds as r, i (i)}
          <div class="round" class:current={turn?.roundIndex === i && detail.status === 'active'}>
            <span class="muted">{i + 1}</span>
            <span class="cname">{r.categoryId ? catName(r.categoryId) : '–'}</span>
            <span class="marks" aria-label="Deine Antworten">
              {#each [0, 1, 2] as n (n)}{@const a = r.myAnswers[n]}<span class={a ? (a.correct ? 'pill-ok' : 'pill-bad') : 'muted'}>{a ? (a.correct ? '●' : '✕') : '○'}</span>{/each}
            </span>
            <span class="marks" aria-label="Antworten des Gegners">
              {#each [0, 1, 2] as n (n)}{@const a = r.opponentAnswers?.[n]}<span class={a ? (a.correct ? 'pill-ok' : 'pill-bad') : 'muted'}>{a ? (a.correct ? '●' : '✕') : '○'}</span>{/each}
            </span>
          </div>
        {/each}
      </div>
      {#if detail.status === 'active'}<button class="danger" onclick={forfeit}>Aufgeben</button>{/if}
    </div>
    {#if error}<p class="error">{error}</p>{/if}
  </div>
{/if}

<style>
  select { font: inherit; padding: 0.7rem; border-radius: 12px; border: 1px solid var(--border); background: var(--bg); color: var(--text); flex: 1; min-width: 0; }
  summary { cursor: pointer; font-weight: 600; }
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
</style>
