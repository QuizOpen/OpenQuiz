<script lang="ts">
  import type { QuestionContent } from './api';
  import { formatEstimate } from './estimate';
  import { i18n, t } from './i18n.svelte';
  import QuestionImage from './QuestionImage.svelte';

  /** Eine Fassung einer Frage; mit `other` ist markiert, was sich gegenüber dieser Fassung ändert. */
  let { content, other }: { content: QuestionContent; other?: QuestionContent | null } = $props();

  /** Die Quelle einer aktuellen Frage steht als „Name, Datum https://…“; die Adresse wird zum Link, nur http(s). */
  const sourceParts = $derived((content.source ?? '').split(/(https?:\/\/\S+)/).filter(Boolean));
</script>

<div class="stack">
  {#if content.image}
    <QuestionImage image={content.image} credit={content.image.credit} />
    <div class="muted" class:changed={other?.image && other.image.alt !== content.image.alt}>{t('review.imageAlt', { alt: content.image.alt })}</div>
  {/if}
  <div class:changed={other && other.text !== content.text}>{content.text}</div>
  {#if content.estimate}
    {@const e = content.estimate}
    <dl>
      {#each [['target', 'qf.estimateTarget'], ['min', 'qf.estimateMin'], ['max', 'qf.estimateMax'], ['step', 'qf.estimateStep']] as const as [field, label] (field)}
        <div class:changed={other?.estimate && (other.estimate[field] !== e[field] || other.estimate.unit !== e.unit)} class:correct={field === 'target'}>
          <dt>{t(label)}:</dt>
          <dd>{formatEstimate(e[field], e, i18n.lang)}</dd>
        </div>
      {/each}
    </dl>
  {:else if content.values}
    <!-- Reihenfolge-Frage: Die Einträge stehen in der richtigen Folge. -->
    <ol>
      {#each content.answers as a, i (i)}
        <li class:changed={other && (other.answers[i] !== a || other.values?.[i] !== content.values[i])}>{a}: {content.values[i]}</li>
      {/each}
    </ol>
  {:else}
    <ol type="A">
      {#each content.answers as a, i (i)}
        <li class:correct={i === content.correctIndex} class:changed={other && other.answers[i] !== a}>{a}{#if i === content.correctIndex} ✓{/if}</li>
      {/each}
    </ol>
  {/if}
  {#if content.source}
    <div class="muted">
      {t('review.source', { source: '' })}{#each sourceParts as part, i (i)}{#if /^https?:\/\//.test(part)}<a href={part} target="_blank" rel="noopener noreferrer">{part}</a>{:else}{part}{/if}{/each}
    </div>
  {/if}
</div>

<style>
  ol { margin: 0; padding-left: 1.4rem; }
  dl, dd { margin: 0; }
  /* Eine lange Adresse schöbe sonst die Karte auf. */
  a { overflow-wrap: anywhere; }
  dl div { display: flex; gap: 0.4rem; }
  .correct { font-weight: 700; }
  .changed { background: var(--ok-bg); border-radius: 4px; }
</style>
