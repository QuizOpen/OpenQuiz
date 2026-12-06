import type { Queryable } from '../db/types';
import { QuestionError, type Difficulty, type QuestionContent, type QuestionInput } from './types';

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];
const clean = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ');

/** Prüft und bereinigt den Inhalt einer Frage. */
export function validateContent(input: QuestionInput): QuestionContent {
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
  const difficulty = input.difficulty ?? 'medium';
  if (!DIFFICULTIES.includes(difficulty)) throw new QuestionError('invalid_input', 'Ungültige Schwierigkeit');
  const source = input.source ? clean(String(input.source)).slice(0, 300) : null;
  return {
    text,
    answers: answers as QuestionContent['answers'],
    correctIndex: input.correctIndex,
    difficulty,
    source: source || null,
  };
}

export function mapContent(row: Record<string, any>): QuestionContent {
  return {
    text: row.text,
    answers: row.answers,
    correctIndex: row.correct_index,
    difficulty: row.difficulty,
    source: row.source ?? null,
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
    `INSERT INTO question_versions (question_id, version, text, answers, correct_index, difficulty, source, authored_by, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [questionId, version, content.text, content.answers, content.correctIndex, content.difficulty, content.source, authorId, now],
  );
}

export async function loadVersion(tx: Queryable, questionId: string, version: number): Promise<QuestionContent> {
  const { rows } = await tx.query(
    'SELECT text, answers, correct_index, difficulty, source FROM question_versions WHERE question_id = $1 AND version = $2',
    [questionId, version],
  );
  if (!rows[0]) throw new QuestionError('not_found', 'Version nicht gefunden');
  return mapContent(rows[0]);
}

export async function categoryExists(tx: Queryable, categoryId: string): Promise<boolean> {
  const { rowCount } = await tx.query('SELECT 1 FROM categories WHERE id = $1', [categoryId]);
  return rowCount > 0;
}

export function sameContent(a: QuestionContent, b: QuestionContent): boolean {
  return (
    a.text === b.text &&
    a.correctIndex === b.correctIndex &&
    a.difficulty === b.difficulty &&
    (a.source ?? null) === (b.source ?? null) &&
    a.answers.every((answer, i) => answer === b.answers[i])
  );
}
