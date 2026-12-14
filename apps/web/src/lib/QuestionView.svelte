<script lang="ts">
  import type { QuestionContent } from './api';
  import { t } from './i18n.svelte';

  /** Eine Fassung einer Frage; mit `other` ist markiert, was sich gegenüber dieser Fassung ändert. */
  let { content, other }: { content: QuestionContent; other?: QuestionContent | null } = $props();
</script>

<div class="stack">
  <div class:changed={other && other.text !== content.text}>{content.text}</div>
  <ol type="A">
    {#each content.answers as a, i (i)}
      <li class:correct={i === content.correctIndex} class:changed={other && other.answers[i] !== a}>{a}{#if i === content.correctIndex} ✓{/if}</li>
    {/each}
  </ol>
  {#if content.source}<div class="muted">{t('review.source', { source: content.source })}</div>{/if}
</div>

<style>
  ol { margin: 0; padding-left: 1.4rem; }
  .correct { font-weight: 700; }
  .changed { background: var(--ok-bg); border-radius: 4px; }
</style>
