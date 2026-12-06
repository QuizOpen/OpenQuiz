<script lang="ts">
  import { onMount } from 'svelte';
  import { REPORT_REASONS, api, type QuestionContent } from '$lib/api';
  import { session } from '$lib/session.svelte';

  interface Item {
    id: string;
    kind: 'new_question' | 'correction';
    questionId: string;
    categoryId: string;
    author: { nickname: string };
    proposed: QuestionContent;
    current: QuestionContent | null;
  }
  interface Locked {
    questionId: string;
    categoryId: string;
    content: QuestionContent;
    reports: { reason: string; count: number }[];
    weight: number;
  }

  let items = $state<Item[]>([]);
  let locked = $state<Locked[]>([]);
  let notes = $state<Record<string, string>>({});
  let error = $state('');
  let loading = $state(true);

  async function load() {
    try {
      const q = await api<{ contributions: Item[]; lockedQuestions: Locked[] }>('GET', '/review/queue');
      items = q.contributions;
      locked = q.lockedQuestions;
      error = '';
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
    loading = false;
  }

  onMount(async () => {
    await session.ensure().catch(() => {});
    await load();
  });

  async function decide(id: string, decision: 'accept' | 'reject') {
    try {
      await api('POST', `/review/contributions/${id}`, { decision, note: notes[id] || undefined });
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
  }

  async function release(questionId: string) {
    try {
      await api('POST', `/review/questions/${questionId}/release`);
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'Fehler';
    }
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
    {#if c.source}<div class="muted">Quelle: {c.source}</div>{/if}
  </div>
{/snippet}

<div class="stack">
  <h1>Review</h1>
  {#if error}<p class="error">{error}</p>{/if}
  {#if loading}<p class="muted">Lade …</p>{:else}
    <section class="stack">
      <h2>Beiträge ({items.length})</h2>
      {#each items as it (it.id)}
        <div class="card stack">
          <div class="muted">{it.kind === 'correction' ? 'Korrektur' : 'Neue Frage'} von {it.author.nickname} · {it.categoryId}</div>
          {#if it.current}
            <div class="cols">
              <div><h3>Bisher</h3>{@render content(it.current)}</div>
              <div><h3>Vorschlag</h3>{@render content(it.proposed, it.current)}</div>
            </div>
          {:else}
            {@render content(it.proposed)}
          {/if}
          <input placeholder="Notiz für den Autor (optional)" maxlength="500" bind:value={notes[it.id]} />
          <div class="row">
            <button onclick={() => decide(it.id, 'accept')}>Freigeben</button>
            <button class="danger" onclick={() => decide(it.id, 'reject')}>Ablehnen</button>
          </div>
        </div>
      {:else}
        <p class="muted">Keine offenen Beiträge. 🎉</p>
      {/each}
    </section>

    <section class="stack">
      <h2>Gemeldete Fragen ({locked.length})</h2>
      {#each locked as q (q.questionId)}
        <div class="card stack">
          <div class="muted">{q.categoryId} · Meldegewicht {q.weight}: {q.reports.map((r) => `${REPORT_REASONS[r.reason] ?? r.reason} ×${r.count}`).join(', ')}</div>
          {@render content(q.content)}
          <p class="muted">Ist die Frage in Ordnung, hebst du die Sperre auf. Sonst reiche über „Fragen beisteuern“ eine Korrektur ein oder bitte einen Admin, sie zu entfernen.</p>
          <button onclick={() => release(q.questionId)}>Sperre aufheben</button>
        </div>
      {:else}
        <p class="muted">Keine gemeldeten Fragen.</p>
      {/each}
    </section>
  {/if}
  <a href="/">Zurück</a>
</div>

<style>
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  @media (max-width: 520px) { .cols { grid-template-columns: 1fr; } }
  ol { margin: 0; padding-left: 1.4rem; }
  .correct { font-weight: 700; }
  .changed { background: var(--ok-bg); border-radius: 4px; }
  h3 { font-size: 0.95rem; margin: 0; }
</style>
