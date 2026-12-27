<script lang="ts">
  import { GAME_CONFIG, imageNeedsTitle, zoomOrigin } from '@openquiz/core';
  import { imageUrl, type ImageCreditView } from './api';
  import { t } from './i18n.svelte';

  interface Props {
    image: { file: string; alt: string; width: number; height: number; focus?: { x: number; y: number } | null };
    /** Während der Frage nur Urheber und Lizenz, und auch die nur, wo die Lizenz es verlangt; danach alles. */
    credit: ImageCreditView | null;
    /**
     * Zoomfrage, solange sie läuft: Der Ausschnitt am Startpunkt weitet sich ab der Millisekunde `from` (`null`, bis
     * das Bild geladen ist); mit `revealed` erscheint rasch das ganze Bild.
     */
    zoom?: { from: number | null; revealed: boolean; onshown: (loaded: boolean) => void } | null;
    /** Hält Platz für zwei Zeilen Nachweis frei, damit die Antworten beim Auflösen nicht nach unten rutschen. */
    reserveCredit?: boolean;
    /** Auf niedrigen Schirmen steht der Nachweis dann im Bild statt darunter, vor und nach der Auflösung. */
    overlayCredit?: boolean;
  }
  let { image, credit, zoom = null, reserveCredit = false, overlayCredit = false }: Props = $props();

  const license = $derived(credit?.license === 'PD' ? t('image.publicDomain') : (credit?.license ?? ''));
  const focus = $derived(image.focus ?? { x: 0.5, y: 0.5 });

  /** Stützstellen der Animation: Die Vergrößerung nimmt um einen festen Faktor je Zeit ab, das wirkt gleichmäßig. */
  const STEPS = 30;
  const scaleAt = (share: number) => `scale(${GAME_CONFIG.zoomStartScale ** (1 - share)})`;

  let picture = $state<HTMLImageElement>();
  let animation: Animation | undefined;
  const from = $derived(zoom?.from ?? null);
  const revealed = $derived(zoom?.revealed ?? false);

  $effect(() => {
    if (!picture || from === null) return;
    const frames = Array.from({ length: STEPS + 1 }, (_, i) => ({ transform: scaleAt(i / STEPS) }));
    const running = picture.animate(frames, { duration: GAME_CONFIG.zoomSeconds * 1000, fill: 'forwards' });
    running.currentTime = from;
    animation = running;
    return () => running.cancel();
  });

  // Aufgelöst: Der Rest läuft im Zeitraffer, statt aufs ganze Bild zu springen.
  $effect(() => {
    if (revealed) animation?.updatePlaybackRate(30);
  });
</script>

<figure class:overlay={overlayCredit}>
  {#if zoom}
    <div class="frame" style:aspect-ratio="{image.width} / {image.height}" style:--ratio={image.width / image.height}>
      <img
        bind:this={picture}
        src={imageUrl(image.file)}
        alt={image.alt}
        style:transform-origin="{zoomOrigin(focus.x) * 100}% {zoomOrigin(focus.y) * 100}%"
        style:transform={scaleAt(0)}
        onload={() => zoom.onshown(true)}
        onerror={() => zoom.onshown(false)}
      />
    </div>
  {:else}
    <!-- Die Maße halten den Platz frei, solange das Bild lädt. -->
    <img src={imageUrl(image.file)} alt={image.alt} width={image.width} height={image.height} />
  {/if}
  {#if credit || reserveCredit}
    <figcaption class="muted" class:reserved={reserveCredit} class:blank={!credit}>
      {#if credit}
        {t('image.credit')}
        {#if credit.title}<span class:optional={!imageNeedsTitle(credit.license)}>„{credit.title}“ ·</span>{/if}
        {#if credit.author}{credit.author} ·{/if}
        {#if credit.licenseUrl}<a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">{license}</a>{:else}{license}{/if}
        {#if credit.sourceUrl}· <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">{t('image.source')}</a>{/if}
        {#if credit.modified}· {t('image.modified')}{/if}
      {/if}
    </figcaption>
  {/if}
</figure>

<style>
  figure { display: grid; justify-items: center; gap: 0.3rem; margin: 0; min-width: 0; max-width: 100%; width: 100%; }
  /* Höhe begrenzt, damit die Antworten auf den Schirm passen; `--image-height` setzt, wer weniger Platz hat. */
  img { max-width: 100%; max-height: var(--image-height, 30vh); width: auto; height: auto; border-radius: 8px; }
  /* Der Rahmen hat schon die Maße des ganzen Bilds; vergrößert wird darin. */
  .frame { width: min(100%, calc(var(--image-height, 30vh) * var(--ratio))); overflow: hidden; border-radius: 8px; isolation: isolate; }
  .frame img { display: block; width: 100%; height: 100%; max-height: none; border-radius: 0; }
  figcaption { font-size: 0.7rem; line-height: 1.4; text-align: center; overflow-wrap: anywhere; }
  figcaption.reserved { min-height: 2.8em; }
  /* Niedrige Schirme (Handys): Dort zählt jede Zeile mehr als eine ruhige Auflösung. Grenze wie in der Spielseite. */
  @media (max-height: 820px) {
    figcaption.reserved { min-height: 0; }
    figcaption.blank { display: none; }
    /* Bild und Nachweis teilen sich eine Zelle; der dunkle Grund hält die Schrift auf jedem Bild lesbar. */
    .overlay > * { grid-area: 1 / 1; }
    .overlay figcaption { align-self: end; position: relative; z-index: 1; max-width: calc(100% - 8px); margin-bottom: 4px; padding: 1px 8px; border-radius: 12px; background: rgb(0 0 0 / 0.65); color: #fff; }
    .overlay a { color: inherit; }
    /* Ein langer Werktitel verdeckte das halbe Bild; er fällt weg, wo die Lizenz ihn nicht verlangt. */
    .overlay .optional { display: none; }
  }
</style>
