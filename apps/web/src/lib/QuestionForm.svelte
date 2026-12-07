<script lang="ts">
  import { untrack } from 'svelte';
  import type { Category, QuestionContent } from './api';
  import { categoryName, t } from './i18n.svelte';

  interface Props {
    categories?: Category[];
    /** Kategorie ist fix (Korrekturen, Admin-Bearbeitung): kein Auswahlfeld. */
    fixedCategory?: boolean;
    initial?: Partial<QuestionContent> & { categoryId?: string };
    submitLabel: string;
    busy?: boolean;
    onsubmit: (value: QuestionContent & { categoryId: string }) => void;
  }
  let { categories = [], fixedCategory = false, initial = {}, submitLabel, busy = false, onsubmit }: Props = $props();

  // Startwerte werden bewusst nur einmal übernommen; der Elternteil erzeugt das Formular bei Bedarf neu (`{#key}`).
  const start = untrack(() => ({ initial, categories }));
  let categoryId = $state(start.initial.categoryId ?? start.categories[0]?.id ?? '');
  let text = $state(start.initial.text ?? '');
  let answers = $state<string[]>([...(start.initial.answers ?? ['', '', '', ''])]);
  let correctIndex = $state(start.initial.correctIndex ?? 0);
  let difficulty = $state<QuestionContent['difficulty']>(start.initial.difficulty ?? 'medium');
  let source = $state(start.initial.source ?? '');

  function submit(e: Event) {
    e.preventDefault();
    onsubmit({
      categoryId,
      text,
      answers: answers as QuestionContent['answers'],
      correctIndex,
      difficulty,
      source: source.trim() || null,
    });
  }
</script>

<form class="stack" onsubmit={submit}>
  {#if !fixedCategory}
    <div>
      <label for="qf-cat">{t('qf.category')}</label>
      <select id="qf-cat" bind:value={categoryId} required>
        {#each categories as c (c.id)}<option value={c.id}>{categoryName(c.id, c.name)}</option>{/each}
      </select>
    </div>
  {/if}
  <div>
    <label for="qf-text">{t('qf.question')}</label>
    <input id="qf-text" bind:value={text} maxlength="300" required placeholder={t('qf.questionPlaceholder')} />
  </div>
  <fieldset>
    <legend>{t('qf.answers')}</legend>
    {#each answers as _, i (i)}
      <div class="row ans">
        <input type="radio" name="correct" aria-label={t('qf.answerCorrect', { n: i + 1 })} checked={correctIndex === i} onchange={() => (correctIndex = i)} />
        <input bind:value={answers[i]} maxlength="100" required aria-label={t('qf.answer', { n: i + 1 })} />
      </div>
    {/each}
  </fieldset>
  <div class="row wrap">
    <div>
      <label for="qf-diff">{t('qf.difficulty')}</label>
      <select id="qf-diff" bind:value={difficulty}>
        <option value="easy">{t('qf.easy')}</option>
        <option value="medium">{t('qf.medium')}</option>
        <option value="hard">{t('qf.hard')}</option>
      </select>
    </div>
    <div style="flex: 1">
      <label for="qf-src">{t('qf.source')}</label>
      <input id="qf-src" bind:value={source} maxlength="300" placeholder={t('qf.sourcePlaceholder')} />
    </div>
  </div>
  <button disabled={busy}>{submitLabel}</button>
</form>

<style>
  select { font: inherit; padding: 0.7rem; border-radius: 12px; border: 1px solid var(--border); background: var(--bg); color: var(--text); width: 100%; }
  fieldset { border: 1px solid var(--border); border-radius: 12px; padding: 0.75rem; }
  legend { font-weight: 600; padding: 0 0.4rem; }
  .ans { margin-bottom: 0.5rem; }
  .ans input[type='radio'] { width: 1.25rem; height: 1.25rem; flex: none; }
</style>
