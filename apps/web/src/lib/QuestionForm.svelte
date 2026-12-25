<script lang="ts">
  import { untrack } from 'svelte';
  import type { Category, QuestionContent, QuestionDraft } from './api';
  import { categoryName, t } from './i18n.svelte';
  import QuestionImage from './QuestionImage.svelte';

  interface Props {
    categories?: Category[];
    /** Kategorie ist fix (Korrekturen, Admin-Bearbeitung): kein Auswahlfeld. */
    fixedCategory?: boolean;
    initial?: Partial<QuestionContent> & { categoryId?: string };
    submitLabel: string;
    busy?: boolean;
    onsubmit: (value: QuestionDraft & { categoryId: string }) => void;
  }
  let { categories = [], fixedCategory = false, initial = {}, submitLabel, busy = false, onsubmit }: Props = $props();

  // Startwerte werden bewusst nur einmal übernommen; der Elternteil erzeugt das Formular bei Bedarf neu (`{#key}`).
  const start = untrack(() => ({ initial, categories }));
  let categoryId = $state(start.initial.categoryId ?? start.categories[0]?.id ?? '');
  let text = $state(start.initial.text ?? '');
  let answers = $state<string[]>([...(start.initial.answers ?? ['', '', '', ''])]);
  let correctIndex = $state(start.initial.correctIndex ?? 0);
  let source = $state(start.initial.source ?? '');
  /** Nur bei einer Bildfrage; das Formular wird dafür neu erzeugt. */
  const image = start.initial.image ?? null;
  let imageAlt = $state(image?.alt ?? '');
  /** Nur bei einer Schätzfrage; sie hat statt der vier Antworten einen Regler. */
  const initialEstimate = start.initial.estimate ?? null;
  let estimate = $state(initialEstimate && { ...initialEstimate, unit: initialEstimate.unit ?? '' });
  const ESTIMATE_FIELDS = [
    ['target', 'qf.estimateTarget'],
    ['min', 'qf.estimateMin'],
    ['max', 'qf.estimateMax'],
    ['step', 'qf.estimateStep'],
  ] as const;
  /** Nur bei einer Reihenfolge-Frage: Die Einträge stehen in der richtigen Folge und haben je einen Wert. */
  const ordering = !!start.initial.values;
  let values = $state<string[]>([...(start.initial.values ?? [])]);

  function submit(e: Event) {
    e.preventDefault();
    onsubmit({
      categoryId,
      text,
      answers: estimate ? [] : answers,
      correctIndex: estimate ? 0 : correctIndex,
      source: source.trim() || null,
      ...(image ? { imageAlt } : {}),
      ...(estimate ? { estimate: { ...estimate, unit: estimate.unit.trim() || null } } : {}),
      ...(ordering ? { values } : {}),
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
  {#if image}
    <QuestionImage {image} credit={image.credit} />
    <div>
      <label for="qf-alt">{t('qf.imageAlt')}</label>
      <input id="qf-alt" bind:value={imageAlt} maxlength="300" required />
    </div>
  {/if}
  <div>
    <label for="qf-text">{t('qf.question')}</label>
    <input id="qf-text" bind:value={text} maxlength="300" required placeholder={t('qf.questionPlaceholder')} />
  </div>
  {#if estimate}
    <fieldset class="stack">
      <legend>{t('qf.estimate')}</legend>
      {#each ESTIMATE_FIELDS as [field, label] (field)}
        <div>
          <label for={`qf-${field}`}>{t(label)}</label>
          <input id={`qf-${field}`} type="number" step="any" bind:value={estimate[field]} required />
        </div>
      {/each}
      <div>
        <label for="qf-unit">{t('qf.estimateUnit')}</label>
        <input id="qf-unit" bind:value={estimate.unit} maxlength="30" />
      </div>
      <p class="muted">{t('qf.estimateHint')}</p>
    </fieldset>
  {:else}
    <fieldset>
      <legend>{t(ordering ? 'qf.entries' : 'qf.answers')}</legend>
      {#each answers as _, i (i)}
        <div class="row ans">
          {#if ordering}
            <span aria-hidden="true">{i + 1}.</span>
            <input bind:value={answers[i]} maxlength="100" required aria-label={t('qf.entry', { n: i + 1 })} />
            <input class="value" bind:value={values[i]} maxlength="30" required aria-label={t('qf.value', { n: i + 1 })} />
          {:else}
            <input type="radio" name="correct" aria-label={t('qf.answerCorrect', { n: i + 1 })} checked={correctIndex === i} onchange={() => (correctIndex = i)} />
            <input bind:value={answers[i]} maxlength="100" required aria-label={t('qf.answer', { n: i + 1 })} />
          {/if}
        </div>
      {/each}
    </fieldset>
  {/if}
  <div>
    <label for="qf-src">{t('qf.source')}</label>
    <input id="qf-src" bind:value={source} maxlength="300" placeholder={t('qf.sourcePlaceholder')} />
  </div>
  <button disabled={busy}>{submitLabel}</button>
</form>

<style>
  select { font: inherit; padding: 0.7rem; border-radius: 12px; border: 1px solid var(--border); background: var(--bg); color: var(--text); width: 100%; }
  fieldset { border: 1px solid var(--border); border-radius: 12px; padding: 0.75rem; }
  legend { font-weight: 600; padding: 0 0.4rem; }
  .ans { margin-bottom: 0.5rem; }
  .ans input[type='radio'] { width: 1.25rem; height: 1.25rem; flex: none; }
  .ans .value { flex: 0 0 5rem; min-width: 0; }
</style>
