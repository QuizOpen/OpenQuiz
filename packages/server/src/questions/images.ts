import { MAX_IMAGE_ALT, MIN_IMAGE_ALT, imageLicenseUrl, imageNeedsCredit } from '@openquiz/core';
import { QuestionError } from './types';

/** Alles, was zu einem Bild genannt werden darf, sobald die Frage beantwortet ist. */
export interface ImageCredit {
  author: string | null;
  license: string;
  licenseUrl: string | null;
  title: string | null;
  sourceUrl: string | null;
  /** Das Bild ist gegenüber der Quelle bearbeitet (etwa zugeschnitten). */
  modified: boolean;
}

/** Bild einer Fassung: Datei (neutraler Name), Alternativtext, Maße und vollständige Angaben. */
export interface QuestionImage {
  file: string;
  alt: string;
  width: number;
  height: number;
  /** Startpunkt einer Zoomfrage als Anteil von Breite und Höhe, sonst `null`. */
  focus: { x: number; y: number } | null;
  credit: ImageCredit;
}

/** Bild während der Frage: ohne Titel und Links, und Urheber und Lizenz nur, wo die Lizenz es verlangt. */
export interface OpenQuestionImage extends Omit<QuestionImage, 'credit'> {
  credit: Pick<ImageCredit, 'author' | 'license'> | null;
}

/** Wählt die Felder einzeln aus, damit kein neues Feld von allein vor der Antwort sichtbar wird. */
export function openImage({ file, alt, width, height, focus, credit }: QuestionImage): OpenQuestionImage {
  const { author, license } = credit;
  return { file, alt, width, height, focus, credit: imageNeedsCredit(license) ? { author, license } : null };
}

/** Spalten und Verknüpfung für Abfragen auf `question_versions v`; `mapImage` liest sie. */
export const IMAGE_COLUMNS = `v.image, v.image_alt, i.width AS image_width, i.height AS image_height, i.license AS image_license,
  i.author AS image_author, i.title AS image_title, i.source_url AS image_source_url, i.modified AS image_modified,
  i.focus_x AS image_focus_x, i.focus_y AS image_focus_y`;
export const IMAGE_JOIN = 'LEFT JOIN images i ON i.file = v.image';

export function mapImage(row: Record<string, any>): QuestionImage | null {
  if (!row.image) return null;
  return {
    file: row.image,
    alt: row.image_alt,
    width: row.image_width,
    height: row.image_height,
    focus: row.image_focus_x === null ? null : { x: row.image_focus_x, y: row.image_focus_y },
    credit: {
      author: row.image_author ?? null,
      license: row.image_license,
      licenseUrl: imageLicenseUrl(row.image_license),
      title: row.image_title ?? null,
      sourceUrl: row.image_source_url ?? null,
      modified: row.image_modified,
    },
  };
}

/**
 * Prüft den Alternativtext. Er darf die richtige Antwort nicht als ganzes Wort nennen; Umschreibungen und
 * abgeleitete Wörter („französisch“) erkennt nur, wer prüft.
 */
export function validateAlt(alt: unknown, correctAnswer: string): string {
  const text = String(alt ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  if (text.length < MIN_IMAGE_ALT || text.length > MAX_IMAGE_ALT) {
    throw new QuestionError('invalid_input', 'Der Alternativtext muss {min} bis {max} Zeichen lang sein', {
      min: MIN_IMAGE_ALT,
      max: MAX_IMAGE_ALT,
    });
  }
  const answer = correctAnswer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`(?<![\\p{L}\\p{N}])${answer}(?![\\p{L}\\p{N}])`, 'iu').test(text)) {
    throw new QuestionError('invalid_input', 'Der Alternativtext darf die richtige Antwort nicht nennen');
  }
  return text;
}
