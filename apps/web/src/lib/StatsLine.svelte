<script lang="ts">
  import { t } from './i18n.svelte';
  import { pct, points, type QuestionStats } from './stats';

  /** Kurzfassung der Statistik einer Frage; mit `choices` auch, wie oft jede Antwort gewählt wurde. */
  let { stats, answers, correctIndex }: { stats: QuestionStats | null; answers?: string[]; correctIndex?: number } = $props();
  const cur = $derived(stats?.current);
</script>

{#if !cur || cur.answers === 0}
  <div class="muted small">{t('stats.noAnswers')}</div>
{:else}
  <div class="small stack tight">
    <div class="row wrap">
      <strong>{t('stats.rate', { rate: pct(cur.rate) })}</strong>
      <span class="muted">{t('stats.answers', { n: cur.answers })}</span>
      {#if cur.timeouts}<span class="muted">· {t('stats.timeouts', { n: cur.timeouts })}</span>{/if}
      {#if cur.avgMs !== null}<span class="muted">· Ø {(cur.avgMs / 1000).toFixed(1)} s</span>{/if}
      {#if cur.discrimination !== null}<span class="muted" class:bad={cur.discrimination < 0}>· {t('stats.discrimination', { d: points(cur.discrimination) })}</span>{/if}
      {#if stats && stats.allVersions.answers > cur.answers}
        <span class="muted">· {t('stats.allVersions', { rate: pct(stats.allVersions.rate), n: stats.allVersions.answers })}</span>
      {/if}
    </div>
    {#if cur.suspicious}<div class="bad">⚠ {t('stats.suspicious')}</div>{/if}
    {#if !cur.enough}<div class="muted">{t('stats.few')}</div>{/if}
    {#if answers}
      <div class="bars">
        {#each answers as a, i (i)}
          {@const n = cur.choices[i] ?? 0}
          <span class="label" class:correct={i === correctIndex}>{a}{#if i === correctIndex} ✓{/if}</span>
          <span class="bar"><span class:correct={i === correctIndex} style:width={`${(n / cur.answers) * 100}%`}></span></span>
          <span class="muted num">{n}</span>
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .small { font-size: 0.85rem; }
  .tight { gap: 0.25rem; }
  .bad { color: var(--bad); }
  .bars { display: grid; grid-template-columns: minmax(0, 1fr) 6rem auto; gap: 0.2rem 0.5rem; align-items: center; }
  .label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .label.correct { font-weight: 700; }
  .bar { height: 0.5rem; background: var(--border); border-radius: 999px; overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--muted); }
  .bar span.correct { background: var(--ok); }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
</style>
