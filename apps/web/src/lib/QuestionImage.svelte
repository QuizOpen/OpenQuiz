<script lang="ts">
  import { imageUrl, type ImageCreditView } from './api';
  import { t } from './i18n.svelte';

  interface Props {
    image: { file: string; alt: string; width: number; height: number };
    /** Während der Frage nur Urheber und Lizenz, und auch die nur, wo die Lizenz es verlangt; danach alles. */
    credit: ImageCreditView | null;
  }
  let { image, credit }: Props = $props();

  const license = $derived(credit?.license === 'PD' ? t('image.publicDomain') : (credit?.license ?? ''));
</script>

<figure>
  <!-- Die Maße halten den Platz frei, solange das Bild lädt. -->
  <img src={imageUrl(image.file)} alt={image.alt} width={image.width} height={image.height} />
  {#if credit}
    <figcaption class="muted">
      {t('image.credit')}
      {#if credit.title}„{credit.title}“ ·{/if}
      {#if credit.author}{credit.author} ·{/if}
      {#if credit.licenseUrl}<a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">{license}</a>{:else}{license}{/if}
      {#if credit.sourceUrl}· <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">{t('image.source')}</a>{/if}
      {#if credit.modified}· {t('image.modified')}{/if}
    </figcaption>
  {/if}
</figure>

<style>
  figure { display: grid; justify-items: center; gap: 0.3rem; margin: 0; min-width: 0; max-width: 100%; }
  /* Höhe begrenzt, damit die Antworten auf den Schirm passen; `--image-height` setzt, wer weniger Platz hat. */
  img { max-width: 100%; max-height: var(--image-height, 30vh); width: auto; height: auto; border-radius: 8px; }
  figcaption { font-size: 0.7rem; line-height: 1.4; text-align: center; overflow-wrap: anywhere; }
</style>
