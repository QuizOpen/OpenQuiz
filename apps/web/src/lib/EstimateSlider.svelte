<script lang="ts">
  import { snapEstimate, type EstimateScale } from '@openquiz/core';
  import { estimateStart, formatEstimate } from './estimate';
  import { i18n, t } from './i18n.svelte';

  /** Der Regler einer **Schätzfrage**. `value` ist `null`, solange der Spieler ihn nicht bewegt hat. */
  let {
    scale,
    value,
    busy = false,
    onchange,
    onsubmit,
  }: { scale: EstimateScale; value: number | null; busy?: boolean; onchange: (value: number) => void; onsubmit: () => void } = $props();

  const current = $derived(value ?? estimateStart(scale));
  const format = (n: number) => formatEstimate(n, scale, i18n.lang);
  /** Die Einheit steht kleiner daneben, sonst bricht der große Wert auf schmalen Displays um. */
  const number = $derived(scale.unit ? format(current).slice(0, -scale.unit.length - 1) : format(current));
  /** Den neuen Wert nach − und + sagt sonst niemand an; beim Ziehen übernimmt das der Regler selbst. */
  let announced = $state('');

  function set(next: number) {
    if (!busy) onchange(snapEstimate(scale, next));
  }

  function step(direction: -1 | 1) {
    set(current + direction * scale.step);
    announced = format(snapEstimate(scale, current + direction * scale.step));
  }
</script>

<div class="estimate">
  <p class="value" class:untouched={value === null} aria-hidden="true">
    {number}{#if scale.unit}{' '}<span class="unit">{scale.unit}</span>{/if}
  </p>
  <span class="sr-only">{announced}</span>
  <div class="control">
    <button class="secondary step" aria-label={t('estimate.less')} onclick={() => step(-1)}>−</button>
    <input
      type="range"
      min={scale.min}
      max={scale.max}
      step={scale.step}
      value={current}
      aria-label={t('estimate.yourGuess')}
      aria-valuetext={format(current)}
      oninput={(e) => {
        announced = '';
        set(e.currentTarget.valueAsNumber);
      }}
    />
    <button class="secondary step" aria-label={t('estimate.more')} onclick={() => step(1)}>+</button>
  </div>
  <div class="limits muted"><span>{format(scale.min)}</span><span>{format(scale.max)}</span></div>
  <button aria-disabled={value === null || busy} class:off={value === null} onclick={() => value !== null && !busy && onsubmit()}>{t('estimate.submit')}</button>
  <p class="muted hint">{t('estimate.hint')}</p>
</div>

<style>
  .estimate { display: grid; gap: 0.5rem; }
  .value { margin: 0; text-align: center; font-size: 2.25rem; font-weight: 800; line-height: 1.1; font-variant-numeric: tabular-nums; color: var(--primary); }
  .value.untouched { color: var(--muted); }
  .unit { font-size: 1.2rem; font-weight: 700; }
  .control { display: flex; align-items: center; gap: 0.6rem; }
  .step { flex: none; width: 3rem; height: 3rem; padding: 0; font-size: 1.5rem; line-height: 1; }
  /* Die Höhe ist die Trefffläche für den Finger; waagerechtes Ziehen darf die Seite nicht mitnehmen. */
  input { flex: 1; min-width: 0; height: 3rem; padding: 0; border: 0; background: transparent; accent-color: var(--primary); touch-action: pan-y; cursor: pointer; }
  .limits { display: flex; justify-content: space-between; gap: 1rem; margin: -0.25rem 3.6rem 0.25rem; font-size: 0.8rem; font-variant-numeric: tabular-nums; }
  button.off { opacity: 0.55; cursor: default; }
  .hint { margin: 0; text-align: center; font-size: 0.85rem; }
</style>
