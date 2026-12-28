<script lang="ts">
  import { CLUB, flameDays } from '@openquiz/core';
  import HeadToHead from '#lib/HeadToHead.svelte';
  import Coin from '#lib/Coin.svelte';
  import LevelMedal from '#lib/LevelMedal.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount, untrack } from 'svelte';
  import { APP_MODE, api, inviteUrl, type ApiOutput } from '#lib/api.ts';
  import Avatar from '#lib/Avatar.svelte';
  import CategoryIcon from '#lib/CategoryIcon.svelte';
  import { NEWS_CATEGORY_ID, SPARKLES_ICON } from '#lib/categoryIcons.ts';
  import { fireConfetti } from '#lib/confetti.ts';
  import DuelStage from '#lib/DuelStage.svelte';
  import EstimateResult from '#lib/EstimateResult.svelte';
  import EstimateSlider from '#lib/EstimateSlider.svelte';
  import InviteShare from '#lib/InviteShare.svelte';
  import NotifyPrompt from '#lib/NotifyPrompt.svelte';
  import { notifications, watchTurns } from '#lib/notifications.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { MAX_REPORT_COMMENT } from '@openquiz/core';
  import { REPORT_REASON_KEYS, categoryName, i18n, reportReason as reasonLabel, t } from '#lib/i18n.svelte.ts';
  import { browserClock, createTurn, emptyTurnView } from '#lib/turn.ts';
  import { markOf, revealOutcome, revealReview, seconds, type Reveal } from '#lib/reveal.ts';
  import NextGame from '#lib/NextGame.svelte';
  import QuestionImage from '#lib/QuestionImage.svelte';
  import OrderPick from '#lib/OrderPick.svelte';
  import OrderSolution from '#lib/OrderSolution.svelte';
  import { solvedEntries } from '#lib/order.ts';
  import { awaitsOthers, waitPollDelay } from '#lib/poll.ts';

  const id = $derived(page.params.id ?? '');

  /** Zug-Ablauf (Frage holen, Countdown, Antwort): siehe #lib/turn.ts. */
  const ui = $state(emptyTurnView());
  const LETTERS = ['A', 'B', 'C', 'D'];
  /** Ab so vielen Zeichen wird die Frage kleiner gesetzt, damit die Antworten auf den Schirm passen. */
  const LONG_QUESTION = 90;
  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const fail = (e: unknown) => (ui.error = e instanceof Error ? e.message : t('common.error'));
  /** Die Meldung steht unter dem Rundenverlauf und läge auf dem Handy sonst unbemerkt unter dem Bildschirmrand. */
  const reveal = (node: HTMLElement) => node.scrollIntoView({ block: 'nearest' });
  const turnFlow = createTurn(
    ui,
    {
      load: () => api('GET', '/games/:id', { params: { id } }),
      startQuestion: () => api('GET', '/games/:id/question', { params: { id } }),
      answer: (choice, estimate, clientMs) => api('POST', '/games/:id/answer', { params: { id }, body: { choice, estimate, clientMs } }),
      chooseCategory: (categoryId) => api('POST', '/games/:id/category', { params: { id }, body: { categoryId } }),
    },
    browserClock,
    { errorText: (e) => (e instanceof Error ? e.message : t('common.error')), reducedMotion },
  );
  const load = turnFlow.load;
  const detail = $derived(ui.detail);
  const question = $derived(ui.question);
  const feedback = $derived(ui.feedback);
  const intro = $derived(ui.intro);
  const timeLeft = $derived(ui.timeLeft);
  const busy = $derived(ui.busy);
  const error = $derived(ui.error);

  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let left = false;
  /** Abfragen in Folge, nach denen die Partie unverändert war; bestimmt den nächsten Abstand. */
  let unchangedPolls = 0;
  const pollKey = () => (ui.detail ? `${ui.detail.status}:${ui.detail.lastActivityAt}` : '');

  /**
   * Solange man auf jemand anderen wartet (Beitritt oder Zug des Gegners), wird nachgefragt, damit es von selbst
   * weitergeht: nur bei sichtbarem Tab (beim Zurückkommen lädt `onVisible` sofort) und mit wachsendem Abstand,
   * solange sich nichts tut (docs/performance.md).
   */
  function schedulePoll() {
    clearTimeout(pollTimer);
    // Eine Abfrage, die beim Verlassen noch lief, plant sonst die nächste.
    if (left) return;
    pollTimer = setTimeout(async () => {
      const waiting = awaitsOthers(detail);
      if (!waiting) unchangedPolls = 0;
      else if (document.visibilityState === 'visible') {
        const before = pollKey();
        await load();
        unchangedPolls = pollKey() === before ? unchangedPolls + 1 : 0;
      }
      if (document.visibilityState === 'visible') refreshReview();
      schedulePoll();
    }, waitPollDelay(unchangedPolls));
  }

  /** Fragen abgeschlossener Runden, ohne Zeitdruck meldbar/korrigierbar. */
  type ReviewQ = ApiOutput<'GET', '/games/:id/rounds/:round/review'>['questions'][number];
  /** `over`: ob die Partie beim Laden zu Ende war; gehört zu den Fragen, sonst widerspräche ein alter Stand dem neuen. */
  let reviews = $state<Record<number, { questions: ReviewQ[]; over: boolean }>>({});
  /** Für welchen Stand der Partie je Rückblick geladen wurde (Antworten des Gegners und Status). */
  let loadedFor: Record<number, string> = {};
  let openRound = $state<number | null>(null);
  let reportReason = $state<Record<string, string>>({});
  let reportComment = $state<Record<string, string>>({});
  /** Frage, deren Meldeformular offen ist. */
  let reporting = $state<string | null>(null);
  let reportState = $state<Record<string, 'sent' | 'locked'>>({});

  const view = $derived(detail?.view ?? null);
  const mySlot = $derived(view?.mySlot ?? 0);
  const turn = $derived(view?.turn ?? null);
  const myTurn = $derived(!!turn && turn.slot === mySlot);
  const catName = (cid: string | null) => categoryName(cid, (cid && detail?.categories[cid]) || '');
  const inviteLink = $derived(detail?.inviteCode ? inviteUrl(detail.inviteCode) : '');
  const over = $derived(detail?.status === 'finished' || detail?.status === 'forfeited');

  async function forfeit() {
    if (!confirm(t('game.confirmForfeit'))) return;
    try {
      turnFlow.show(await api('POST', '/games/:id/forfeit', { params: { id } }));
    } catch (e) {
      fail(e);
    }
  }

  /** Lehnt die Revanche ab; die Partie ist dann abgebrochen. */
  async function declineRematch() {
    if (!confirm(t(detail?.challenge ? 'game.confirmDeclineChallenge' : 'game.confirmDecline'))) return;
    try {
      turnFlow.show(await api('POST', '/games/:id/rematch/decline', { params: { id } }));
    } catch (e) {
      fail(e);
    }
  }

  async function cancelInvite() {
    if (!confirm(t('game.confirmWithdrawInvite'))) return;
    try {
      await api('DELETE', '/games/:id', { params: { id } });
      await goto('/');
    } catch (e) {
      fail(e);
    }
  }

  function toggleRound(i: number) {
    openRound = openRound === i ? null : i;
  }

  async function loadReview(i: number, stateKey: string) {
    loadedFor[i] = stateKey;
    const ended = over;
    try {
      const res = await api('GET', '/games/:id/rounds/:round/review', { params: { id, round: i } });
      // Eine überholte Antwort darf keine neuere überschreiben.
      if (loadedFor[i] === stateKey) reviews = { ...reviews, [i]: { questions: res.questions, over: ended } };
    } catch (e) {
      if (loadedFor[i] !== stateKey) return;
      delete loadedFor[i];
      // Was schon dasteht, bleibt stehen; der Takt von `schedulePoll` versucht es wieder, auch nach dem Ende der Partie.
      if (reviews[i]) return;
      fail(e);
      openRound = null;
    }
  }

  /** Lädt den aufgeklappten Rückblick, wenn er fehlt oder veraltet ist. */
  function refreshReview() {
    const i = openRound;
    if (i === null || !detail) return;
    const stateKey = `${view?.rounds[i]?.opponentAnswers?.length ?? 0} ${detail.status}`;
    if (loadedFor[i] !== stateKey) void loadReview(i, stateKey);
  }

  $effect(() => {
    // Neu prüfen, wenn auf- oder zugeklappt wird oder sich die Partie ändert.
    void openRound;
    void detail;
    untrack(refreshReview);
  });

  async function report(q: ReviewQ) {
    try {
      const res = await api('POST', '/questions/:id/report', {
        params: { id: q.questionId },
        body: { reason: reportReason[q.questionId] ?? 'wrong_answer', comment: reportComment[q.questionId]?.trim() || undefined },
      });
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
        content: {
          text: q.text,
          answers: q.estimate ? [] : q.answers,
          correctIndex: q.correctIndex,
          source: null,
          image: q.image,
          estimate: q.estimate && { ...q.estimate, target: q.duel!.target! },
          values: q.ordering?.values ?? null,
        },
      }),
    );
    void goto('/contribute');
  }

  /** Speichert den Gegner in der Freundesliste, um ihn später direkt herauszufordern. */
  async function addFriend() {
    const opponent = detail?.opponent;
    if (!opponent) return;
    try {
      await api('POST', '/friends/:accountId', { params: { accountId: opponent.id } });
      savedFriend = true;
      if (ui.detail) ui.detail = { ...ui.detail, opponentIsFriend: true };
    } catch (e) {
      fail(e);
    }
  }

  /** Eben als Freund gespeichert: kurze Bestätigung an der Stelle des Knopfs. */
  let savedFriend = $state(false);

  /** Was die Partie in den gemeinsamen Clubs gebracht hat, je Art in einer Zeile. Nach einer Niederlage steht nichts da. */
  const clubLines = $derived.by(() => {
    const results = detail?.clubResults ?? [];
    const lost = !!view && view.winner !== 'draw' && view.winner !== mySlot;
    return {
      scored: results.filter((r) => (r.points ?? 0) > 0),
      overLimit: lost ? [] : results.filter((r) => r.points === null),
    };
  });
  /** Die drei Zeichen ●✕○ einer Runde in Worten. */
  /** Zeichen, Farbe und Vorlesetext je Antwort in der Rundenübersicht. */
  const MARKS = {
    unplayed: { sign: '○', cls: 'muted', label: 'game.markOpen' },
    point: { sign: '●', cls: 'pill-ok', label: 'game.markRight' },
    miss: { sign: '✕', cls: 'pill-bad', label: 'game.markWrong' },
    pending: { sign: '◐', cls: '', label: 'game.markPending' },
  } as const;
  const marksLabel = (label: string, answers: readonly { correct: boolean; point?: boolean | null }[] | null | undefined) =>
    `${label}: ${[0, 1, 2].map((n) => t(MARKS[markOf(answers?.[n])].label)).join(', ')}`;

  const shown = $derived(feedback ? revealOutcome(feedback) : null);
  /** Ergebnis und Punkt einer Zoomfrage, am Bild an der Stelle der Restzeit. */
  const zoomVerdict = $derived(
    shown?.oneSentence ? { text: shown.oneSentence.map((key) => t(key, { name: opponentName })).join(' · '), mark: shown.mark } : null,
  );

  /*
   * Fokus im Spiel: Knöpfe verschwinden, während der Zug weiterläuft. Jede neue Frage bekommt den Fokus, damit
   * Screenreader sie vorlesen. Andere Überschriften nur, wenn der Spieler gezogen hat und der Fokus verloren
   * ging; Nachladen allein nimmt ihn nie.
   */
  let played = false;
  const focusQuestion = (node: HTMLElement) => node.focus();
  function focusIfLost(node: HTMLElement) {
    if (played && (!document.activeElement || document.activeElement === document.body)) node.focus();
  }

  const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

  /** Startet sofort eine neue Partie gegen denselben Gegner. */
  async function rematch() {
    try {
      const g = await api('POST', '/games/:id/rematch', { params: { id } });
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
    schedulePoll();
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      unchangedPolls = 0;
      void load();
      schedulePoll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      left = true;
      turnFlow.dispose();
      clearTimeout(pollTimer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  });

  // Wechsel auf eine andere Partie (Revanche): SvelteKit behält die Seite, also den Stand der alten verwerfen.
  let shownId = untrack(() => id);
  $effect(() => {
    if (id === shownId) return;
    shownId = id;
    turnFlow.dispose();
    Object.assign(ui, emptyTurnView());
    reviews = {};
    loadedFor = {};
    openRound = null;
    reportReason = {};
    reportComment = {};
    reporting = null;
    reportState = {};
    savedFriend = false;
    played = false;
    unchangedPolls = 0;
    void load();
  });

  // Wird man beim Nachladen wieder dran, Bescheid geben (nur wenn der Tab im Hintergrund liegt).
  $effect(() => {
    if (detail?.status === 'active') watchTurns([{ id: detail.id, myTurn, opponent: detail.opponent?.nickname ?? null }], false);
  });

  // Im Tab-Titel anzeigen, dass man dran ist (hilft, wenn das Fenster im Hintergrund liegt).
  $effect(() => {
    const waiting = myTurn && detail?.status === 'active' && !ui.started && !ui.question;
    document.title = waiting ? t('game.yourTurnTitle') : 'OpenQuiz';
  });

  const result = $derived.by(() => {
    if (!view || !over) return null;
    if (view.winner === 'draw') return { text: t('game.draw'), cls: '' };
    return view.winner === mySlot ? { text: t('game.won'), cls: 'pill-ok' } : { text: t('game.lost'), cls: 'pill-bad' };
  });
  const opponentName = $derived(detail?.opponent?.nickname ?? (detail?.status === 'waiting' ? '…' : t('common.deletedPlayer')));
  const me = $derived({ id: session.account?.id ?? null, avatar: session.account?.avatar ?? null, flame: flameDays(session.account?.streakDays ?? 0), nickname: session.account?.nickname ?? t('game.you') });
  const opponent = $derived({ id: detail?.opponent?.id ?? null, avatar: detail?.opponent?.avatar ?? null, flame: detail?.opponent?.flame ?? 0, nickname: opponentName });
  /** Nur die Zufallspartie wird benannt; bei allen anderen bleibt das Label leer. */
  const modeLabel = $derived(detail?.mode === 'random' ? t('common.randomOpponent') : '');
  /** Zu Beginn (noch keine eigene Antwort) stehen sich die Avatare groß gegenüber, außerhalb einer laufenden Frage. */
  const duelStart = $derived(
    detail?.status === 'active' && !!view && view.rounds.every((r) => r.myAnswers.length === 0) && !question && !intro,
  );

  /** Partie, deren Ergebnis schon als gesehen gemeldet ist. */
  let seenId = '';

  // Solange das niemand sieht (Tab im Hintergrund), gilt es nicht als gesehen; beim Zurückkommen lädt die Seite neu.
  $effect(() => {
    if (!result || question || document.visibilityState !== 'visible' || seenId === id) return;
    seenId = id;
    // Schlägt das fehl, bleibt die Partie auf der Startseite als neu stehen; der nächste Aufruf versucht es wieder.
    void api('POST', '/games/:id/seen', { params: { id } }).catch(() => (seenId = ''));
    // Die Partie hat XP gebracht: neu laden, damit ein Levelaufstieg hier seine Medaille bekommt.
    void session.refresh().catch(() => {});
  });

  // Sieg: Konfetti, einmal je Partie und Gerät (auch wenn man das Ende erst später öffnet).
  $effect(() => {
    if (result?.cls !== 'pill-ok' || question || document.visibilityState !== 'visible') return;
    const key = `oq_confetti_${id}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch {
      /* ohne Speicher: trotzdem feiern */
    }
    fireConfetti();
  });
</script>

{#snippet friendAction()}
  {#if detail?.opponentIsFriend}<span class="muted small">{t('friends.added')}</span>
  {:else}<button class="textlink" onclick={addFriend}>{t('friends.add')}</button>{/if}
{/snippet}

{#snippet aiBadge(cid: string | null)}
  {#if cid === NEWS_CATEGORY_ID}
    <span class="badge ai">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={SPARKLES_ICON} /></svg>
      {t('game.aiBadge')}
    </span>
  {/if}
{/snippet}

{#snippet reviewOpponent(line: Reveal['opponentLine'])}
  {#if line}
    <p class="muted small opp-timeout"><span class="pin-inline"><Avatar id={opponent.id} avatar={opponent.avatar} flame={opponent.flame} size={20} /></span>{t(line, { name: opponentName })}</p>
  {/if}
{/snippet}

{#snippet roundCells(r: NonNullable<typeof view>['rounds'][number], i: number, reviewable: boolean)}
  <span class="muted">{i + 1}</span>
  <span class="cname">
    <CategoryIcon id={r.categoryId} size={22} />
    <span class="ctext">{r.categoryId ? catName(r.categoryId) : '–'}</span>
    {#if reviewable}<span class="chev" aria-hidden="true">›</span>{/if}
  </span>
  <span class="marks" role="img" aria-label={marksLabel(t('game.yourAnswers'), r.myAnswers)}>
    {#each [0, 1, 2] as n (n)}{@const m = MARKS[markOf(r.myAnswers[n])]}<span class={m.cls}>{m.sign}</span>{/each}
  </span>
  <span class="marks" role="img" aria-label={marksLabel(t('game.opponentAnswers'), r.opponentAnswers)}>
    {#each [0, 1, 2] as n (n)}{@const m = MARKS[markOf(r.opponentAnswers?.[n])]}<span class={m.cls}>{m.sign}</span>{/each}
  </span>
{/snippet}

{#if !detail}
  {#if error}<div class="card stack"><p class="error">{error}</p><a class="button secondary" href="/">{t('common.home')}</a></div>{:else}<p class="muted">{t('common.loading')}</p>{/if}
{:else if detail.status === 'waiting'}
  <div class="card stack">
    <h1>{t('game.shareInvite')}</h1>
    <p class="muted">{t('game.shareInviteText')}</p>
    <InviteShare link={inviteLink} />
    <button class="danger" onclick={cancelInvite}>{t('game.withdrawInvite')}</button>
  </div>
{:else if detail.status === 'cancelled'}
  <div class="card stack">
    <h1>{detail.lapsed ? t('game.lapsedTitle') : t(detail.challenge ? 'home.challengeDeclined' : 'game.cancelledTitle')}</h1>
    <div class="finale">
      <div class="finalist"><Avatar id={me.id} avatar={me.avatar} flame={me.flame} size={64} /><span class="fname">{me.nickname}</span></div>
      <div class="finalist"><Avatar id={opponent.id} avatar={opponent.avatar} flame={opponent.flame} size={64} /><span class="fname">{opponentName}</span></div>
    </div>
    <p class="muted">
      {detail.lapsed
        ? t('game.lapsedText')
        : view?.mySlot === 1
          ? t(detail.challenge ? 'game.challengeDeclinedByYou' : 'game.cancelledByYou')
          : t(detail.challenge ? 'game.challengeDeclinedByOpponent' : 'game.cancelledByOpponent', { name: opponentName })}
    </p>
    <NextGame currentId={id} newOpponent />
    <a class="button secondary" href="/">{t('common.home')}</a>
  </div>
{:else if view}
  <div class="stack">
    {#if detail.canDeclineRematch}
      <div class="card stack rematch-invite" role="status">
        {#if detail.challenge}
          <p><strong>{detail.challenge.clubName
                ? t('game.challengedInClub', { name: opponentName, club: detail.challenge.clubName })
                : t('game.challenged', { name: opponentName })}</strong></p>
        {:else}
          <p><strong>{t('game.rematchInvited', { name: opponentName })}</strong></p>
        {/if}
        <button class="danger" onclick={declineRematch}>{detail.challenge ? t('game.challengeDecline') : t('game.rematchDecline')}</button>
      </div>
    {/if}
    {#if duelStart}
      <DuelStage me={{ ...me, score: view.scores[mySlot] }} opponent={{ ...opponent, score: view.scores[mySlot === 0 ? 1 : 0] }} mode={modeLabel} />
    {:else if !result || question}
      <!-- Während einer Frage schrumpft der Stand auf eine Zeile, damit Frage und Antworten auf den Schirm passen. -->
      <div class="card scoreboard" class:compact={!!question}>
        <div class="player">
          <Avatar id={me.id} avatar={me.avatar} flame={me.flame} size={question ? 28 : 48} />
          <div class="muted pname">{me.nickname}</div>
          <div class="big">{view.scores[mySlot]}</div>
        </div>
        <div class="muted mid">{question ? ':' : modeLabel}</div>
        <div class="player theirs">
          <Avatar id={opponent.id} avatar={opponent.avatar} flame={opponent.flame} size={question ? 28 : 48} />
          <div class="muted pname">{opponentName}</div>
          <div class="big">{view.scores[mySlot === 0 ? 1 : 0]}</div>
        </div>
      </div>
    {/if}

    {#if question}
      <!-- Vor dem Ergebnis: Die Auflösung der letzten Frage bleibt stehen, auch wenn die Partie schon vorbei ist. -->
      {@const n = question.questionIndex + 1}
      <div class="turnview" class:pictured={!!question.image} class:zooming={question.duel === 'zoom'}>
        <div class="path" role="img" aria-label={t('game.questionOf', { n, total: question.totalQuestions })}>
          {#each { length: question.totalQuestions }, i}
            {#if i}<span class="link" class:done={i < n}></span>{/if}
            <span class="dot" class:done={i < n - 1} class:now={i === n - 1}></span>
          {/each}
        </div>

        <!-- Die Restzeit läuft als Linie im Verlauf des Logos um die Frage ab. -->
        <div class="question">
          <svg class="frame" aria-hidden="true">
            <defs><linearGradient id="question-frame" x1="0" y1="1" x2="1" y2="0"><stop class="from" offset="0" /><stop class="to" offset="1" /></linearGradient></defs>
            <rect class="track" x="1" y="1" rx="24" />
            <rect class="run" class:low={timeLeft < 5} class:out={timeLeft <= 0} x="1" y="1" rx="24" pathLength="100" stroke="url(#question-frame)" style:stroke-dashoffset={100 - (timeLeft / question.secondsLimit) * 100} />
          </svg>
          <span class="qcat"><CategoryIcon id={question.categoryId} size={20} />{catName(question.categoryId)}</span>
          <!-- Steht leer bereit, damit die Warnung angesagt wird, sobald sie erscheint. -->
          <p class="sr-only" role="status">{!feedback && timeLeft > 0 && timeLeft <= 5 ? t('game.timeAlmostUp') : ''}</p>
          <h2 class:long={question.text.length > LONG_QUESTION} tabindex="-1" use:focusQuestion>{question.text}</h2>
          {#if question.image}
            {#key question.questionId}
              <div class="qimage">
                <QuestionImage
                  image={question.image}
                  credit={feedback?.imageCredit ?? question.image.credit}
                  zoom={question.duel === 'zoom' ? { from: ui.zoomFrom, revealed: !!feedback, onshown: turnFlow.imageShown } : null}
                  reserveCredit
                  overlayCredit />
              </div>
            {/key}
          {/if}
          {#if zoomVerdict}
            <!-- Angesagt wird der Satz in der Auflösung darunter, dort steht der Bereich schon bereit. -->
            <span class="secs verdict {zoomVerdict.mark}" aria-hidden="true">{zoomVerdict.text}</span>
          {:else}
            <span class="secs" role="progressbar" aria-label={t('game.timeLeft')} aria-valuetext={t('game.seconds', { n: Math.ceil(timeLeft) })} aria-valuemin="0" aria-valuemax={question.secondsLimit} aria-valuenow={Math.ceil(timeLeft)}>{Math.ceil(timeLeft)} s</span>
          {/if}
        </div>

        <div class="stack" aria-live="polite">
          {#if question.estimate && feedback}
            {#if feedback.duel}<EstimateResult scale={question.estimate} duel={feedback.duel} {me} {opponent} />{/if}
          {:else if question.estimate}
            <EstimateSlider scale={question.estimate} value={ui.guess} {busy} onchange={(v) => (ui.guess = v)} onsubmit={() => { played = true; void turnFlow.answer(null); }} />
          {:else if question.ordering}
            {#if feedback?.solution}
              {@const mine = Array.isArray(feedback.choice) ? feedback.choice : null}
              <OrderSolution entries={solvedEntries(question.answers, feedback.solution.values, feedback.solution.order, mine)} />
            {:else}
              {#key question.questionId}
                <OrderPick answers={question.answers} {busy} onsubmit={(order) => { played = true; void turnFlow.answer(order); }} />
              {/key}
            {/if}
          {:else}
            <ol class="answers">
              {#each question.answers as text, i (i)}
                {@const mine = !!feedback && feedback.choice === i}
                {@const theirs = !!feedback?.opponent && feedback.opponent.choice === i}
                {@const right = !!feedback && i === feedback.correctIndex}
                {@const wrong = !!feedback && i === feedback.choice && !feedback.correct}
                <li>
                  <button class="answer" class:ok={right} class:bad={wrong} class:crowded={mine && theirs} aria-disabled={busy || !!feedback || (question.duel === 'zoom' && ui.zoomFrom === null)} onclick={() => { played = true; void turnFlow.answer(i); }}
                    ><span class="node" aria-hidden="true">{right ? '✓' : wrong ? '✕' : LETTERS[i]}</span><span class="text">{text}{#if right || wrong}<span class="sr-only">{` (${t(right ? 'game.answerRight' : 'game.answerWrong')})`}</span>{/if}</span>{#if mine || theirs}<span class="pins"
                        >{#if mine}{@const time = shown?.times.mine}<span class="pin"><Avatar id={me.id} avatar={me.avatar} flame={me.flame} size={32} label={t('game.youChose')} />{#if time != null}<span class="ptime">{seconds(time, i18n.lang)}</span>{/if}</span>{/if}{#if theirs}{@const time = shown?.times.theirs}<span class="pin theirs"
                            ><Avatar id={opponent.id} avatar={opponent.avatar} flame={opponent.flame} size={32} label={t('game.opponentChose', { name: opponentName })} />{#if time != null}<span class="ptime">{seconds(time, i18n.lang)}</span>{/if}</span
                          >{/if}</span
                      >{/if}</button>
                </li>
              {/each}
            </ol>
            {#if question.duel === 'zoom' && !feedback}<p class="muted zoom-hint">{t('zoom.hint')}</p>{/if}
          {/if}
          {#if feedback && shown}
            {#if zoomVerdict}
              <p class="sr-only">{zoomVerdict.text}</p>
            {:else}
              {#if shown.verdict}<p class={feedback.correct ? 'pill-ok' : 'pill-bad'}>{t(shown.verdict)}</p>{/if}
              {#if shown.pointLine}<p class="muted duel-point">{t(shown.pointLine, { name: opponentName })}</p>{/if}
            {/if}
            {#if shown.opponentLine}
              <p class="muted opp-timeout"><span class="pin-inline"><Avatar id={opponent.id} avatar={opponent.avatar} flame={opponent.flame} size={24} /></span>{t(shown.opponentLine, { name: opponentName })}</p>
            {/if}
          {/if}
        </div>
      </div>
    {:else if result}
      <LevelMedal delayMs={1500} />
      <div class="card result">
        <h1 class={result.cls} tabindex="-1" use:focusIfLost>{result.text}</h1>
        {#if modeLabel || detail.eloChange !== null}<p class="muted mode">{modeLabel}{#if detail.eloChange !== null}{#if modeLabel}&nbsp;· {/if}Elo {signed(detail.eloChange)}{/if}</p>{/if}
        {#if detail.status === 'forfeited'}<p class="muted mode">{t('game.forfeited')}</p>{/if}
        <div class="finale" class:draw={view.winner === 'draw'}>
          {#each [{ p: me, slot: mySlot }, { p: opponent, slot: mySlot === 0 ? 1 : 0 }] as side (side.slot)}
            <div class="finalist" class:winner={view.winner === side.slot} class:loser={view.winner !== 'draw' && view.winner !== side.slot}>
              <div class="portrait">
                <Avatar id={side.p.id} avatar={side.p.avatar} flame={side.p.flame} size={view.winner === side.slot ? 80 : 64} />
              </div>
              <span class="fname">
                {#if view.winner === side.slot}<span class="trophy" aria-hidden="true">🏆</span>{/if}
                {side.p.nickname}
              </span>
              <strong class="big">{view.scores[side.slot]}</strong>
            </div>
          {/each}
        </div>

        {#if detail.record}<div class="fact"><HeadToHead record={detail.record} name={opponentName} /></div>{/if}
        {#each detail.mastery as m (`${m.categoryId}-${m.tier}`)}
          <p class="fact mastery">
            <Coin tier={m.tier} />
            <a href="/stats">{t('mastery.reached', { tier: t(`mastery.tier${m.tier as 1 | 2 | 3}`), category: catName(m.categoryId) })}</a>
            <strong class="pill-ok">+{m.xp} XP</strong>
          </p>
        {/each}
        {#if clubLines.scored.length}
          <p class="fact row between">
            <strong class="pill-ok">{t('club.earned', { n: clubLines.scored[0]!.points ?? 0 })}</strong>
            <span class="clubs">
              {#each clubLines.scored as c (c.clubId)}<a href={`/club/${c.clubId}`}>{c.name}</a>{/each}
            </span>
          </p>
        {/if}
        {#if clubLines.overLimit.length}
          <p class="fact muted small">
            <span class="clubs">{#each clubLines.overLimit as c (c.clubId)}<a href={`/club/${c.clubId}`}>{c.name}</a>{/each}</span>:
            {t('club.weekLimit', { n: CLUB.countedPerPairPerWeek })}
          </p>
        {/if}
        {#if detail.opponent && (!detail.opponentIsFriend || savedFriend)}
          <p class="fact" aria-live="polite">{@render friendAction()}</p>
        {/if}

        <div class="actions-end">
          {#if detail.opponent}<button onclick={rematch}>{t('game.rematch')}</button>{/if}
          <NextGame currentId={id} newOpponent compact />
        </div>
      </div>
    {:else if myTurn && turn?.action === 'choose_category'}
      <div class="card stack">
        <h2 tabindex="-1" use:focusIfLost>{t('game.chooseCategory', { n: turn.roundIndex + 1 })}</h2>
        {#each view.rounds[turn.roundIndex]?.categoryChoices ?? [] as cid (cid)}
          <button class="secondary cat" disabled={busy} onclick={() => { played = true; void turnFlow.chooseCategory(cid); }}><CategoryIcon id={cid} size={32} />{catName(cid)}{@render aiBadge(cid)}</button>
        {/each}
      </div>
    {:else if myTurn && intro}
      <div class="intro card" role="status" aria-live="polite">
        <div class="intro-ring"></div>
        <div class="intro-label">{t('game.round', { n: (turn?.roundIndex ?? 0) + 1 })}</div>
        <div class="intro-icon"><CategoryIcon id={intro} size={64} /></div>
        <div class="intro-name">{catName(intro)}</div>
        {@render aiBadge(intro)}
      </div>
    {:else if myTurn && turn?.action === 'answer' && !ui.started}
      {@const cid = view.rounds[turn.roundIndex]?.categoryId ?? null}
      <div class="card stack ready">
        <h2 tabindex="-1" use:focusIfLost>{t('game.yourTurnAgain')}</h2>
        <div class="ready-cat">
          <CategoryIcon id={cid} size={96} />
          <span class="ready-name">{catName(cid)}</span>
          {@render aiBadge(cid)}
        </div>
        <button onclick={() => { played = true; void turnFlow.start(); }}>{t('game.startTurn')}</button>
      </div>
    {:else if myTurn}
      <p class="muted">{t('game.loadingQuestion')}</p>
    {:else}
      <div class="card stack">
        <div class="waiting">
          <span class="thinker"><Avatar id={opponent.id} avatar={opponent.avatar} flame={opponent.flame} size={56} /><span class="thought" aria-hidden="true"><span></span><span></span><span></span></span></span>
          <h2 tabindex="-1" use:focusIfLost>{t('game.opponentsTurn', { name: opponentName })}</h2>
        </div>
        {#if APP_MODE || (notifications.enabled && notifications.push)}
          <p class="muted">{t('game.notifyLater')}</p>
        {:else if notifications.enabled}
          <p class="muted">{t('notify.tabOnly')}</p>
        {:else}
          <NotifyPrompt />
        {/if}
        <NextGame currentId={id} />
        <a class="button secondary" href="/">{t('common.home')}</a>
      </div>
    {/if}

    <div class="card stack">
      <div class="rounds">
        <div class="round head">
          <h2 class="card-title">{t('game.rounds')}</h2>
          <span class="who"><Avatar id={me.id} avatar={me.avatar} flame={me.flame} size={28} label={t('game.yourAnswers')} /></span>
          <span class="who"><Avatar id={opponent.id} avatar={opponent.avatar} flame={opponent.flame} size={28} label={t('game.opponentAnswers')} /></span>
        </div>
        {#each view.rounds as r, i (i)}
          {@const current = turn?.roundIndex === i && detail.status === 'active'}
          {#if r.myAnswers.length >= 3}
            <button
              class="round clickable"
              class:current
              class:open={openRound === i}
              aria-expanded={openRound === i}
              aria-label={[
                t('game.roundReview', { n: i + 1, category: catName(r.categoryId) }),
                marksLabel(t('game.yourAnswers'), r.myAnswers),
                marksLabel(t('game.opponentAnswers'), r.opponentAnswers),
              ].join('. ')}
              onclick={() => toggleRound(i)}>
              {@render roundCells(r, i, true)}
            </button>
            {#if openRound === i}
              <div class="review">
                {#each reviews[i]?.questions ?? [] as q, qi (q.questionId)}
                  {@const r = revealReview(q, reviews[i]!.over)}
                  <div class="rq">
                    <p class="qtext"><span class="muted">{qi + 1}.</span> {q.text}</p>
                    {#if q.image}<div class="rimage"><QuestionImage image={q.image} credit={q.image.credit} /></div>{/if}
                    {#if q.estimate && q.duel}
                      <EstimateResult scale={q.estimate} duel={q.duel} {me} {opponent} />
                    {:else if q.ordering}
                      <OrderSolution entries={solvedEntries(q.answers, q.ordering.values, [0, 1, 2, 3], q.ordering.mine)} />
                      <!-- Hat der Gegner sortiert, steht seine Zeile direkt an der Folge. -->
                      {#if q.ordering.theirs}{@render reviewOpponent(r.opponentLine)}{/if}
                    {:else}
                      <ul class="ans">
                        {#each q.answers as text, n (n)}
                          {@const mine = n === q.myChoice}
                          {@const theirs = q.opponentAnswer?.choice === n}
                          {@const myTime = mine ? r.times.mine : null}
                          {@const theirTime = theirs ? r.times.theirs : null}
                          <li class:ok={n === q.correctIndex} class:bad={mine && !q.correct}>
                            <span class="rtext">{text}{#if n === q.correctIndex}&nbsp;✓{/if}</span>
                            {#if mine || theirs}<span class="rpins"
                                >{#if mine}<span class="rpin"><Avatar id={me.id} avatar={me.avatar} flame={me.flame} size={22} label={t('game.youChose')} />{#if myTime !== null}<span class="ptime">{seconds(myTime, i18n.lang)}</span>{/if}</span>{/if}{#if theirs}<span class="rpin"><Avatar id={opponent.id} avatar={opponent.avatar} flame={opponent.flame} size={22} label={t('game.opponentChose', { name: opponentName })} />{#if theirTime !== null}<span class="ptime">{seconds(theirTime, i18n.lang)}</span>{/if}</span>{/if}</span
                              >{/if}
                          </li>
                        {/each}
                      </ul>
                    {/if}
                    {#if r.pointLine}<p class="muted small duel-point">{t(r.pointLine, { name: opponentName })}</p>{/if}
                    {#if !q.estimate && r.timedOut}
                      <p class="muted small opp-timeout"><span class="pin-inline"><Avatar id={me.id} avatar={me.avatar} flame={me.flame} size={20} /></span>{t('game.timeUp')}</p>
                    {/if}
                    {#if !q.ordering?.theirs}{@render reviewOpponent(r.opponentLine)}{/if}
                    {#if reportState[q.questionId]}
                      <p class="pill-ok small">{t('game.thanksReport')}{reportState[q.questionId] === 'locked' ? t('game.underReview') : ''}</p>
                    {:else if reporting === q.questionId}
                      <form class="report" onsubmit={(e) => { e.preventDefault(); void report(q); }}>
                        <select bind:value={reportReason[q.questionId]} aria-label={t('game.reportReason')}>
                          {#each REPORT_REASON_KEYS as k (k)}<option value={k} selected={k === 'wrong_answer'}>{reasonLabel(k)}</option>{/each}
                        </select>
                        <textarea bind:value={reportComment[q.questionId]} maxlength={MAX_REPORT_COMMENT} rows="3" placeholder={t('game.reportComment')} aria-label={t('game.reportComment')}></textarea>
                        <div class="actions">
                          <button class="mini" type="submit">{t('game.reportSend')}</button>
                          <button class="mini" type="button" onclick={() => (reporting = null)}>{t('common.cancel')}</button>
                        </div>
                      </form>
                    {:else}
                      <div class="actions">
                        <button class="mini" onclick={() => (reporting = q.questionId)}>{t('game.report')}</button>
                        {#if session.can('propose_correction')}<button class="mini" onclick={() => suggestCorrection(q)}>{t('game.correct.suggest')}</button>{/if}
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
      <!-- Während einer Frage läuft die Zeit, dann lenkt hier nichts ab. -->
      {#if detail.status === 'active' && !question && !intro && detail.opponent && (!detail.opponentIsFriend || savedFriend)}
        <p class="friend" aria-live="polite">{@render friendAction()}</p>
      {/if}
      {#if detail.status === 'active'}<button class="danger" onclick={forfeit}>{t('game.forfeit')}</button>{/if}
    </div>
    {#if error}<p class="error" role="alert" use:reveal>{error}</p>{/if}
  </div>
{/if}

<style>
  select { font: inherit; padding: 0.7rem; border-radius: 12px; border: 1px solid var(--border); background: var(--bg); color: var(--text); flex: 1; min-width: 0; }
  .big { font-size: 2rem; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
  .cat, .answer { text-align: left; }
  .cat { display: flex; align-items: center; gap: 0.75rem; }
  .ai { display: inline-flex; align-items: center; gap: 0.17rem; font-size: 0.5rem; line-height: 1.5; padding: 0.07rem 0.33rem; }
  .ai svg { width: 0.57rem; height: 0.57rem; }
  /* In der Kategorieauswahl sitzt das Emblem unten rechts im Knopf. */
  .cat .ai { flex: none; align-self: flex-end; margin: 0 -0.5rem -0.35rem auto; }
  .ready-cat { display: grid; justify-items: center; gap: 0.4rem; padding: 0.5rem 0; line-height: 0; }
  .ready-name { font-size: 1.6rem; font-weight: 800; color: var(--primary); line-height: 1.2; text-align: center; }
  .scoreboard { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 0.5rem; text-align: center; }
  .player { display: grid; justify-items: center; gap: 0.2rem; min-width: 0; }
  .pname { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .scoreboard.compact { padding: 0.5rem 0.75rem; }
  .compact .player { display: flex; align-items: center; gap: 0.5rem; }
  .compact .player.theirs { flex-direction: row-reverse; }
  .compact .pname { flex: 1; text-align: left; }
  .compact .theirs .pname { text-align: right; }
  .compact .big { font-size: 1.35rem; }
  .turnview { display: flex; flex-direction: column; gap: 1rem; }
  .path { display: flex; align-items: center; padding: 0 20%; }
  /* Die Punkte sind die sichtbare Anzeige „Frage 1 von 3“: offen grau umrandet, beantwortet gefüllt, aktuell ein dicker Ring. */
  .dot { width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid var(--muted); flex: none; }
  .dot.done { background: var(--primary); border-color: var(--primary); }
  .dot.now { width: 13px; height: 13px; border: 3px solid var(--primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 18%, transparent); }
  .link { flex: 1; height: 1.5px; background: var(--border); }
  .link.done { background: var(--primary); }
  .question { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); align-content: center; justify-items: center; gap: 0.6rem; min-height: 11rem; margin-bottom: 0.5rem; padding: 1.5rem 1.25rem 1.75rem; text-align: center; background: var(--card); border-radius: 24px; }
  /* Der Zeitrahmen liegt über der ganzen Karte; Klicks gehen durch zu den Links im Bildnachweis. */
  .frame { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
  .frame rect { width: calc(100% - 2px); height: calc(100% - 2px); fill: none; }
  .from { stop-color: var(--grad-from); }
  .to { stop-color: var(--grad-to); }
  .track { stroke: var(--border); stroke-width: 1.5; }
  .run { stroke-width: 2.5; stroke-linecap: round; stroke-dasharray: 100; transition: stroke-dashoffset 0.1s linear; }
  .run.low { stroke: var(--bad); }
  /* Ohne das bliebe bei abgelaufener Zeit das runde Linienende als Punkt stehen. */
  .run.out { visibility: hidden; }
  .qcat { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.7rem; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: var(--primary); }
  .question h2 { margin: 0; max-width: 100%; font-size: 1.35rem; font-weight: 500; line-height: 1.3; overflow-wrap: break-word; hyphens: auto; }
  .question h2.long { font-size: 1.15rem; }
  /* Das Bild bekommt, was Kopf, Frage und vier Antworten vom Schirm übrig lassen. */
  .qimage { --image-height: clamp(6rem, 100dvh - 39.5rem, 30vh); max-width: 100%; }
  .zooming .qimage { --image-height: clamp(7rem, 100dvh - 40rem, 36vh); width: 100%; display: grid; justify-items: center; }
  .pictured .question { padding-bottom: 1.1rem; }
  .rimage { --image-height: 9rem; }
  .zoom-hint { margin: 0; text-align: center; font-size: 0.85rem; }
  .secs { position: absolute; bottom: -0.75rem; background: var(--bg); border-radius: 999px; padding: 0 0.7rem; font-size: 1.1rem; font-variant-numeric: tabular-nums; color: var(--primary); }
  /*
   * Statt der Restzeit: Ergebnis und Punkt der Zoomfrage, die Farbe folgt dem Punkt. Einzeilig, sonst verdeckt der
   * Satz den Bildnachweis; ein langer Name steht am Ende und wird gekürzt.
   */
  .verdict { max-width: calc(100% - 1rem); margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-block: 0.1rem; border: 1.5px solid currentColor; font-size: 0.95rem; font-weight: 700; line-height: 1.35; }
  .verdict.point { color: var(--ok); }
  .verdict.miss { color: var(--bad); }
  .verdict.pending { color: var(--text); }
  .answers { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
  .answers li { display: grid; }
  .answer { position: relative; display: flex; align-items: center; gap: 0.9rem; min-height: 3.6rem; padding: 0.55rem 3.25rem 0.55rem 0.8rem; font-weight: 500; }
  .answer:active:not([aria-disabled='true']) { transform: scale(0.98); }
  /*
   * Niedrige Schirme (Handys, in der App bei rund 700 bis 750 px): Bildfragen rücken zusammen, damit alle vier
   * Antworten ohne Scrollen erreichbar sind. Grenze wie in QuestionImage.
   */
  @media (max-height: 820px) {
    .pictured, .pictured .answers { gap: 0.4rem; }
    .pictured .question { gap: 0.35rem; min-height: 0; padding-top: 0.75rem; padding-bottom: 1.1rem; }
    .pictured .answer { min-height: 2.9rem; padding-top: 0.3rem; padding-bottom: 0.3rem; }
    /* Die Kategorie steht schon in Ankündigung und Rundenverlauf; vorgelesen wird sie weiterhin. */
    .pictured .qcat { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .pictured .qimage { --image-height: clamp(6rem, 100dvh - 32rem, 30vh); }
    .zooming .qimage { --image-height: clamp(6.5rem, 100dvh - 33.5rem, 36vh); }
  }
  .node { flex: none; display: grid; place-items: center; width: 2.1rem; height: 2.1rem; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--primary) 45%, transparent); background: var(--card); font-size: 0.85rem; color: var(--primary); }
  .ok .node { background: var(--ok); border-color: var(--ok); color: var(--card); font-weight: 800; }
  .bad .node { border-color: var(--bad); color: var(--bad); }
  .text { flex: 1; min-width: 0; overflow-wrap: break-word; hyphens: auto; }
  /* Haben beide dasselbe gewählt, stehen beide Avatare nebeneinander. */
  .answer.crowded { padding-right: 6.25rem; }
  /* Gesperrt nur den Text dämpfen, damit die Avatare kräftig bleiben. */
  .answer[aria-disabled='true'] { cursor: default; }
  /* Während der Auflösung gibt es nichts zu bedienen; der Fokus bleibt für Screenreader, der Ring stört nur. */
  .answer[aria-disabled='true']:focus-visible { outline: none; }
  .answer[aria-disabled='true']:not(.ok):not(.bad) { color: var(--muted); }
  /* Überschriften bekommen den Fokus nur fürs Vorlesen; bedienen lässt sich daran nichts. */
  h1[tabindex='-1']:focus, h2[tabindex='-1']:focus { outline: none; }
  .pins { position: absolute; right: 0.5rem; top: 50%; display: flex; gap: 0.25rem; line-height: 0; transform: translateY(-50%); }
  /* Die eigene Wahl erscheint sofort, die des Gegners kurz danach. */
  .pin { transform: scale(0); animation: pin-pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1) 0.1s forwards; }
  .pin.theirs { animation-delay: 0.35s; }
  /* Zoomfrage: die Antwortzeit unter dem Avatar. */
  .pin, .rpin { display: grid; justify-items: center; }
  .ptime { font-size: 0.7rem; line-height: 1.1; font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--muted); }
  .duel-point { margin: 0; }
  /* Passt die Antwort nicht in einer Zeile neben die Avatare, rutschen diese darunter, statt ein Wort zu zerteilen. */
  .rtext { flex: 1 1 auto; min-width: 0; }
  .rpins { display: flex; gap: 0.15rem; margin-left: auto; line-height: 0; }
  .waiting { display: flex; align-items: center; gap: 1.4rem; }
  .waiting h2 { margin: 0; }
  .thinker { position: relative; line-height: 0; flex: none; }
  .thinker :global(.avatar) { animation: think 2.8s ease-in-out infinite; transform-origin: 50% 90%; }
  .thought { position: absolute; top: -0.35rem; right: -1.1rem; display: inline-flex; gap: 0.18rem; padding: 0.3rem 0.4rem; border-radius: 999px; background: var(--card); border: 1px solid var(--border); }
  .thought span { width: 0.35rem; height: 0.35rem; border-radius: 50%; background: var(--muted); animation: dot 1.4s ease-in-out infinite; }
  .thought span:nth-child(2) { animation-delay: 0.2s; }
  .thought span:nth-child(3) { animation-delay: 0.4s; }
  @keyframes think { 0%, 100% { transform: rotate(0); } 30% { transform: rotate(-6deg); } 60% { transform: rotate(4deg); } }
  @keyframes dot { 0%, 60%, 100% { opacity: 0.25; transform: none; } 30% { opacity: 1; transform: translateY(-3px); } }
  .finale { display: flex; justify-content: center; align-items: flex-end; gap: 2rem; padding-top: 0.75rem; }
  .finalist { display: grid; justify-items: center; gap: 0.25rem; min-width: 0; }
  .portrait { position: relative; line-height: 0; }
  .fname { font-weight: 600; max-width: 8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .finalist.winner :global(.avatar) { animation: cheer 1.2s cubic-bezier(0.3, 1.6, 0.5, 1) 0.2s 3 both; }
  .finalist.loser :global(.avatar) { filter: grayscale(0.6); opacity: 0.8; }
  .finale.draw .finalist :global(.avatar) { animation: cheer 1.4s ease-in-out 0.2s 2; }
  /* Der Pokal steht neben dem Namen: Am Avatar hängt nur, was dem Spieler gehört (Rahmen, Flamme). */
  .trophy { display: inline-block; animation: trophy-in 0.6s cubic-bezier(0.2, 1.6, 0.4, 1) 0.4s both; }
  .result { display: flex; flex-direction: column; gap: 0.6rem; }
  .result h1 { margin: 0; text-align: center; font-size: 1.75rem; }
  .mode { margin: -0.4rem 0 0; text-align: center; font-size: 0.85rem; }
  .result .big { font-size: 2.25rem; }
  .result .loser .fname, .result .loser .big { opacity: 0.55; }
  .fact { margin: 0; border-top: 1px solid var(--border); padding-top: 0.6rem; }
  .clubs a:not(:last-child)::after { content: ', '; }
  .mastery { display: flex; align-items: center; gap: 0.6rem; }
  .mastery a { flex: 1; font-weight: 600; }
  .friend { margin: 0; text-align: center; }
  .textlink { background: transparent; color: var(--primary); border: 0; padding: 0.35rem 0; font-size: 0.875rem; }
  .actions-end { display: flex; flex-direction: column; gap: 0.5rem; margin-top: 0.25rem; }
  @keyframes cheer { 0%, 100% { transform: none; } 40% { transform: translateY(-14px) rotate(-4deg); } 70% { transform: translateY(0) rotate(3deg); } }
  @keyframes trophy-in { from { opacity: 0; transform: scale(0.2) rotate(-30deg); } to { opacity: 1; transform: none; } }
  .opp-timeout { display: flex; align-items: center; gap: 0.4rem; margin: 0; }
  .pin-inline { line-height: 0; }
  @keyframes pin-pop { to { transform: scale(1); } }
  .answer { background: var(--card); color: var(--text); border-color: var(--border); }
  .answer.ok { background: var(--ok-bg); border-color: var(--ok); color: var(--text); }
  .answer.bad { background: var(--bad-bg); border-color: var(--bad); color: var(--text); }
  .rounds { display: grid; gap: 0.35rem; }
  /* Feste Spaltenbreiten: Jede Zeile ist ein eigenes Grid, die Spalten sollen trotzdem untereinander stehen. */
  .round { display: grid; grid-template-columns: 1.25rem minmax(0, 1fr) 3.6rem 3.6rem; gap: 0.75rem; align-items: center; padding: 0.25rem 0.5rem; border-radius: 8px; }
  .round.head { padding-bottom: 0.4rem; }
  .round.head h2 { grid-column: 1 / 3; margin: 0; }
  .who { display: flex; justify-content: center; }
  .round.current { background: var(--bg); }
  .marks { display: flex; justify-content: space-between; font-size: 0.9rem; }
  /* ●, ✕ und ○ sind verschieden breit; jedes Zeichen bekommt dieselbe Zelle. */
  .marks > span { width: 1.1rem; text-align: center; }
  .cname { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
  .ctext { min-width: 0; overflow-wrap: break-word; hyphens: auto; }
  /* Schmale Handys: engere Spalten, damit die Kategorienamen ungetrennt bleiben. */
  @media (max-width: 380px) {
    .round, button.round { gap: 0.4rem; grid-template-columns: 1.25rem minmax(0, 1fr) 3.2rem 3.2rem; }
    .cname { gap: 0.3rem; }
    .marks > span { width: 1rem; }
  }
  button.round { font: inherit; font-weight: 400; width: 100%; text-align: left; background: transparent; color: var(--text); border: 0; border-radius: 8px; padding: 0.25rem 0.5rem; cursor: pointer; }
  button.round:hover, button.round.open { background: var(--bg); }
  .chev { display: inline-block; margin-left: 0.25rem; color: var(--muted); transition: transform 0.15s ease; }
  .open .chev { transform: rotate(90deg); }
  .review { display: grid; gap: 0.5rem; margin: 0 0 0.5rem 1.75rem; padding-left: 0.75rem; border-left: 2px solid var(--border); }
  .rq { display: grid; gap: 0.35rem; padding: 0.25rem 0; font-size: 0.9rem; }
  .qtext { margin: 0; font-weight: 600; }
  .small { margin: 0; font-size: 0.85rem; }
  .ans { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.25rem; }
  /* Lange Wörter brechen um, sonst schieben sie den Rückblick aus der Karte. */
  .ans li { display: flex; flex-wrap: wrap; align-items: center; align-content: flex-start; column-gap: 0.25rem; padding: 0.25rem 0.45rem; border-radius: 6px; border: 1px solid var(--border); font-size: 0.85rem; overflow-wrap: break-word; hyphens: auto; }
  .ans li.ok { background: var(--ok-bg); border-color: var(--ok); }
  .ans li.bad { background: var(--bad-bg); border-color: var(--bad); }
  .actions { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
  .report { display: grid; gap: 0.4rem; }
  .report select, .report textarea { padding: 0.35rem 0.5rem; border-radius: 8px; font-size: 0.85rem; }
  .report textarea { font-family: inherit; border: 1px solid var(--border); background: var(--bg); color: var(--text); resize: vertical; }
  button.mini { background: transparent; color: var(--primary); border: 1px solid var(--border); border-radius: 8px; padding: 0.35rem 0.7rem; font-size: 0.85rem; }

  /* Ankündigung der Kategorie vor der ersten Frage einer Runde */
  .intro { position: relative; display: grid; place-items: center; min-height: 14rem; overflow: hidden; text-align: center; animation: intro-in 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.2) both; }
  .intro-ring { position: absolute; width: 6rem; height: 6rem; border-radius: 50%; border: 4px solid var(--primary); opacity: 0; animation: intro-ring 1.6s ease-out 0.15s both; }
  .intro-label { color: var(--muted, #667); font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; font-size: 0.85rem; animation: intro-up 0.5s ease-out 0.2s both; }
  .intro-icon { line-height: 0; margin: 0.4rem 0 0.2rem; animation: intro-pop 0.7s cubic-bezier(0.2, 1.4, 0.4, 1) 0.25s both; }
  .intro-name { font-size: 2rem; font-weight: 800; color: var(--primary); animation: intro-pop 0.7s cubic-bezier(0.2, 1.4, 0.4, 1) 0.35s both; }
  @keyframes intro-in { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: none; } }
  @keyframes intro-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
  @keyframes intro-pop { from { opacity: 0; transform: scale(0.4) rotate(-6deg); } to { opacity: 1; transform: none; } }
  @keyframes intro-ring { 0% { opacity: 0.8; transform: scale(0.3); } 100% { opacity: 0; transform: scale(3.2); } }
  @media (prefers-reduced-motion: reduce) {
    .intro, .intro-ring, .intro-label, .intro-name, .intro-icon { animation: none; }
    .pin { animation: none; transform: none; }
    .thinker :global(.avatar), .thought span, .finalist :global(.avatar), .trophy { animation: none !important; }
    .intro-ring { display: none; }
  }
</style>
