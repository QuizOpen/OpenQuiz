import type { Queryable } from '../db/types';
import { IMAGE_COLUMNS, IMAGE_JOIN, mapImage, validateAlt, type QuestionImage } from './images';
import { QuestionError, type QuestionContent, type QuestionInput } from './types';

const clean = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ');

/**
 * Prüft und bereinigt den Inhalt einer Frage; `image` ist das Bild, zu dem er gehört. Bei einer Reihenfolge-Frage
 * (`ordering`) stehen die Antworten in der richtigen Folge und haben je einen Wert.
 */
export function validateContent(input: QuestionInput, image: QuestionImage | null = null, ordering = false): QuestionContent {
  const text = clean(String(input.text ?? ''));
  if (text.length < 10 || text.length > 300) {
    throw new QuestionError('invalid_input', 'Die Frage muss 10 bis 300 Zeichen lang sein');
  }
  if (!text.endsWith('?') && !/[.:…]$/.test(text) && !/_{2,}$/.test(text)) {
    // Weiche Regel: Fragen enden meist mit „?" – wir verlangen nur ein Satzzeichen.
    throw new QuestionError('invalid_input', 'Die Frage sollte mit einem Fragezeichen enden');
  }
  if (!Array.isArray(input.answers) || input.answers.length !== 4) {
    throw new QuestionError('invalid_input', 'Es werden genau 4 Antworten benötigt');
  }
  const answers = input.answers.map((a) => clean(String(a ?? '')));
  if (answers.some((a) => a.length < 1 || a.length > 100)) {
    throw new QuestionError('invalid_input', 'Jede Antwort muss 1 bis 100 Zeichen lang sein');
  }
  if (new Set(answers.map((a) => a.toLowerCase())).size !== 4) {
    throw new QuestionError('invalid_input', 'Die Antworten müssen verschieden sein');
  }
  if (!Number.isInteger(input.correctIndex) || input.correctIndex < 0 || input.correctIndex > 3) {
    throw new QuestionError('invalid_input', 'Die richtige Antwort muss einer der vier Antworten sein');
  }
  let values: string[] | null = null;
  if (ordering) {
    values = Array.isArray(input.values) ? input.values.map((v) => clean(String(v ?? ''))) : [];
    if (values.length !== 4 || values.some((v) => v.length < 1 || v.length > 30)) {
      throw new QuestionError('invalid_input', 'Jeder Eintrag braucht einen Wert von 1 bis 30 Zeichen');
    }
  }
  const source = input.source ? clean(String(input.source)).slice(0, 300) : null;
  return {
    text,
    answers: answers as QuestionContent['answers'],
    correctIndex: ordering ? 0 : input.correctIndex,
    source: source || null,
    values,
    image: image && { ...image, alt: validateAlt(input.imageAlt ?? image.alt, answers[input.correctIndex]!) },
  };
}

export function mapContent(row: Record<string, any>): QuestionContent {
  return {
    text: row.text,
    answers: row.answers,
    correctIndex: row.correct_index,
    source: row.source ?? null,
    image: mapImage(row),
    values: row.answer_values ?? null,
  };
}

export async function insertVersion(
  tx: Queryable,
  questionId: string,
  version: number,
  content: QuestionContent,
  authorId: string | null,
  now: Date,
): Promise<void> {
  await tx.query(
    `INSERT INTO question_versions (question_id, version, text, answers, correct_index, source, authored_by, created_at, image, image_alt, answer_values)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      questionId, version, content.text, content.answers, content.correctIndex, content.source, authorId, now,
      content.image?.file ?? null, content.image?.alt ?? null, content.values,
    ],
  );
}

export async function loadVersion(tx: Queryable, questionId: string, version: number): Promise<QuestionContent> {
  const { rows } = await tx.query(
    `SELECT v.text, v.answers, v.correct_index, v.source, v.answer_values, ${IMAGE_COLUMNS} FROM question_versions v ${IMAGE_JOIN}
      WHERE v.question_id = $1 AND v.version = $2`,
    [questionId, version],
  );
  if (!rows[0]) throw new QuestionError('not_found', 'Version nicht gefunden');
  return mapContent(rows[0]);
}

/** Fragetyp der Kategorie, `null`, wenn es sie nicht gibt. */
export async function categoryType(tx: Queryable, categoryId: string): Promise<string | null> {
  const { rows } = await tx.query<{ question_type: string }>('SELECT question_type FROM categories WHERE id = $1', [categoryId]);
  return rows[0]?.question_type ?? null;
}

export function sameContent(a: QuestionContent, b: QuestionContent): boolean {
  return (
    a.text === b.text &&
    a.correctIndex === b.correctIndex &&
    (a.source ?? null) === (b.source ?? null) &&
    a.image?.file === b.image?.file &&
    a.image?.alt === b.image?.alt &&
    a.answers.every((answer, i) => answer === b.answers[i]) &&
    a.values?.join('\n') === b.values?.join('\n')
  );
}
