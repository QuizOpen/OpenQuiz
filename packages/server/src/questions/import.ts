import { createHash } from 'node:crypto';
import {
  ESTIMATE_QUESTION_TYPE,
  IMAGE_FILE_PATTERN,
  imageLicenseUrl,
  imageNeedsCredit,
  isImageLicense,
  questionTypeHasImage,
  questionTypeIsOrdering,
  type Estimate,
} from '@openquiz/core';
import type { Db } from '../db/types';
import { estimateValues, validateContent } from './content';
import type { QuestionImage } from './images';
import { QuestionError } from './types';

export interface ImportFile {
  language?: string;
  source?: string;
  license?: string;
  questions: ImportQuestion[];
}

export interface ImportQuestion {
  category: string;
  text: string;
  /** Die richtige Antwort; die Reihenfolge der vier Antworten wird beim Import gemischt. Fehlt bei Schätzfragen. */
  correct?: string;
  wrong?: string[];
  /** Nur bei Schätzfragen, statt `correct` und `wrong`: richtiger Wert und Regler. */
  estimate?: Estimate;
  /** Nur bei Reihenfolge-Fragen statt `correct` und `wrong`: die vier Einträge in der richtigen Folge … */
  order?: string[];
  /** … und je Eintrag der Wert, nach dem sortiert wird. */
  values?: string[];
  source?: string;
  /** Nur bei Bildfragen, siehe data/images/README.md. */
  image?: ImportImage;
}

export interface ImportImage {
  /** Dateiname in data/images. */
  file: string;
  /** Alternativtext in der Sprache der Datei, ohne die Lösung zu nennen. */
  alt: string;
  width: number;
  height: number;
  license: string;
  author?: string;
  title?: string;
  sourceUrl?: string;
  modified?: boolean;
  /** Nur bei Zoomfragen: Startpunkt `[x, y]` als Anteil von Breite und Höhe. */
  focus?: [number, number];
}

export interface ImportOptions {
  /** `unverified` (Standard) braucht noch eine Freigabe; `approved` ist sofort im Spiel. */
  status?: 'unverified' | 'approved';
  origin?: 'import' | 'ai';
  /** Ab diesem Zeitpunkt gilt jede importierte Frage als abgelaufen (siehe Kategorie „Aktuelles“). */
  expiresAt?: Date;
  /** Fest vorgegebener Zufall macht den Import wiederholbar. */
  now?: () => Date;
}

export interface ImportResult {
  imported: number;
  duplicates: number;
  invalid: { index: number; reason: string }[];
}

/** Stabile Mischung je Frage: gleiche Frage ergibt immer dieselbe Reihenfolge. */
function shuffled(answers: string[], seed: string): { answers: string[]; correctIndex: number } {
  const keyed = answers.map((a, i) => ({ a, i, k: createHash('sha256').update(`${seed}|${a}`).digest('hex') }));
  keyed.sort((x, y) => (x.k < y.k ? -1 : x.k > y.k ? 1 : 0));
  return { answers: keyed.map((e) => e.a), correctIndex: keyed.findIndex((e) => e.i === 0) };
}

/** Prüft die Angaben zu einem Bild und bringt sie in die Form, in der die API sie ausliefert. */
export function checkImage(image: ImportImage): QuestionImage {
  if (!IMAGE_FILE_PATTERN.test(image.file)) throw new QuestionError('invalid_input', 'Ungültiger Name der Bilddatei');
  if (![image.width, image.height].every((n) => Number.isInteger(n) && n > 0)) {
    throw new QuestionError('invalid_input', 'Ungültige Bildmaße');
  }
  if (!isImageLicense(image.license)) {
    throw new QuestionError('invalid_input', 'Unbekannte Bildlizenz "{license}"', { license: String(image.license) });
  }
  const author = image.author?.trim() || null;
  if (!author && imageNeedsCredit(image.license)) throw new QuestionError('invalid_input', 'Für diese Bildlizenz fehlt der Urheber');
  const sourceUrl = image.sourceUrl ?? null;
  if (sourceUrl !== null && !/^https?:\/\/\S+$/.test(sourceUrl)) {
    throw new QuestionError('invalid_input', 'Die Bildquelle muss eine http(s)-Adresse sein');
  }
  const focus = image.focus ?? null;
  if (focus !== null && !(Array.isArray(focus) && focus.length === 2 && focus.every((n) => typeof n === 'number' && n >= 0 && n <= 1))) {
    throw new QuestionError('invalid_input', 'Ungültiger Startpunkt im Bild');
  }
  return {
    file: image.file,
    alt: image.alt,
    width: image.width,
    height: image.height,
    focus: focus && { x: focus[0], y: focus[1] },
    credit: {
      author,
      license: image.license,
      licenseUrl: imageLicenseUrl(image.license),
      title: image.title?.trim() || null,
      sourceUrl,
      modified: image.modified ?? false,
    },
  };
}

/**
 * Bild- und Reihenfolge-Fragen haben oft denselben Text („Welches Land hat diese Flagge?“): Erst mit dem Bild oder
 * denselben Einträgen ist eine Frage doppelt.
 */
const duplicateKey = (text: string, image: string | null | undefined, entries: readonly string[] | null) =>
  `${text.toLowerCase()}|${image ?? ''}|${entries ? [...entries].sort().join('|').toLowerCase() : ''}`;

/**
 * Importiert Fragen aus einer Datei. Bereits vorhandene Fragen (gleicher Text, gleiches Bild und bei
 * Reihenfolge-Fragen gleiche Einträge, gleiche Sprache) werden übersprungen.
 */
export async function importQuestions(db: Db, file: ImportFile, opts: ImportOptions = {}): Promise<ImportResult> {
  const now = (opts.now ?? (() => new Date()))();
  const language = file.language ?? 'de';
  const status = opts.status ?? 'unverified';
  const origin = opts.origin ?? 'import';
  const licenseNote = [file.source, file.license].filter(Boolean).join(', ') || null;
  const result: ImportResult = { imported: 0, duplicates: 0, invalid: [] };

  const known = await db.query<{ text: string; image: string | null; entries: string[] | null }>(
    `SELECT v.text, v.image, CASE WHEN v.answer_values IS NOT NULL THEN v.answers END AS entries FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
      WHERE q.language = $1`,
    [language],
  );
  const seen = new Set(known.rows.map((r) => duplicateKey(r.text, r.image, r.entries)));
  const categories = new Map(
    (await db.query<{ id: string; question_type: string }>('SELECT id, question_type FROM categories')).rows.map((r) => [r.id, r.question_type]),
  );

  for (const [index, q] of file.questions.entries()) {
    try {
      const type = categories.get(q.category);
      if (!type) throw new QuestionError('invalid_input', 'Unbekannte Kategorie "{category}"', { category: q.category });
      if (questionTypeHasImage(type) !== Boolean(q.image)) {
        throw new QuestionError('invalid_input', 'Die Frage passt nicht zum Fragetyp der Kategorie');
      }
      const ordering = questionTypeIsOrdering(type);
      if (ordering !== Boolean(q.order) || (type === ESTIMATE_QUESTION_TYPE) !== Boolean(q.estimate)) {
        throw new QuestionError('invalid_input', 'Die Frage passt nicht zum Fragetyp der Kategorie');
      }
      let mixed: { answers: string[]; correctIndex: number };
      if (ordering) {
        // Die Folge ist die Lösung; gemischt wird erst bei der Anzeige, für jeden Spieler anders.
        mixed = { answers: q.order!, correctIndex: 0 };
      } else if (q.estimate) {
        mixed = { answers: [], correctIndex: 0 };
      } else {
        if (!Array.isArray(q.wrong) || q.wrong.length !== 3) throw new QuestionError('invalid_input', 'Es werden genau 3 falsche Antworten benötigt');
        mixed = shuffled([q.correct!, ...q.wrong], q.text);
      }
      const content = validateContent(
        { text: q.text, ...mixed, values: q.values, source: q.source ?? file.source, estimate: q.estimate },
        q.image ? checkImage(q.image) : null,
        ordering,
      );
      const key = duplicateKey(content.text, content.image?.file, content.values && content.answers);
      if (seen.has(key)) {
        result.duplicates++;
        continue;
      }
      seen.add(key);
      await db.transaction(async (tx) => {
        const { rows } = await tx.query<{ id: string }>(
          `INSERT INTO questions (category_id, language, status, origin, created_at, expires_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [q.category, language, status, origin, now, opts.expiresAt ?? null],
        );
        const { image } = content;
        // Ein Bild dient mehreren Fragen (etwa de und en); seine Angaben bleiben, wie sie zuerst angelegt wurden.
        if (image) {
          const c = image.credit;
          await tx.query(
            `INSERT INTO images (file, width, height, license, author, title, source_url, modified, focus_x, focus_y)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (file) DO NOTHING`,
            [image.file, image.width, image.height, c.license, c.author, c.title, c.sourceUrl, c.modified, image.focus?.x ?? null, image.focus?.y ?? null],
          );
        }
        await tx.query(
          `INSERT INTO question_versions (question_id, version, text, answers, correct_index, source, license_note, created_at, image, image_alt,
                                          estimate_target, estimate_min, estimate_max, estimate_step, estimate_unit, answer_values)
           VALUES ($1, 1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
          [
            rows[0]!.id, content.text, content.answers, content.correctIndex, content.source, licenseNote, now,
            image?.file ?? null, image?.alt ?? null,
            ...estimateValues(content.estimate), content.values,
          ],
        );
      });
      result.imported++;
    } catch (err) {
      if (!(err instanceof QuestionError)) throw err;
      result.invalid.push({ index, reason: err.message });
    }
  }
  return result;
}
