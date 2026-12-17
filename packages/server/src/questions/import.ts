import { createHash } from 'node:crypto';
import type { Db } from '../db/types';
import { validateContent } from './content';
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
  /** Die richtige Antwort; die Reihenfolge der vier Antworten wird beim Import gemischt. */
  correct: string;
  wrong: string[];
  source?: string;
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

/** Importiert Fragen aus einer Datei. Bereits vorhandene Fragen (gleicher Text, gleiche Sprache) werden übersprungen. */
export async function importQuestions(db: Db, file: ImportFile, opts: ImportOptions = {}): Promise<ImportResult> {
  const now = (opts.now ?? (() => new Date()))();
  const language = file.language ?? 'de';
  const status = opts.status ?? 'unverified';
  const origin = opts.origin ?? 'import';
  const licenseNote = [file.source, file.license].filter(Boolean).join(', ') || null;
  const result: ImportResult = { imported: 0, duplicates: 0, invalid: [] };

  const known = await db.query<{ text: string }>(
    `SELECT v.text FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
      WHERE q.language = $1`,
    [language],
  );
  const seen = new Set(known.rows.map((r) => r.text.toLowerCase()));
  const categories = new Set((await db.query<{ id: string }>('SELECT id FROM categories')).rows.map((r) => r.id));

  for (const [index, q] of file.questions.entries()) {
    try {
      if (!categories.has(q.category)) throw new QuestionError('invalid_input', 'Unbekannte Kategorie "{category}"', { category: q.category });
      if (!Array.isArray(q.wrong) || q.wrong.length !== 3) throw new QuestionError('invalid_input', 'Es werden genau 3 falsche Antworten benötigt');
      const mixed = shuffled([q.correct, ...q.wrong], q.text);
      const content = validateContent({
        text: q.text,
        answers: mixed.answers,
        correctIndex: mixed.correctIndex,
        source: q.source ?? file.source,
      });
      if (seen.has(content.text.toLowerCase())) {
        result.duplicates++;
        continue;
      }
      seen.add(content.text.toLowerCase());
      await db.transaction(async (tx) => {
        const { rows } = await tx.query<{ id: string }>(
          `INSERT INTO questions (category_id, language, status, origin, created_at, expires_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [q.category, language, status, origin, now, opts.expiresAt ?? null],
        );
        await tx.query(
          `INSERT INTO question_versions (question_id, version, text, answers, correct_index, source, license_note, created_at)
           VALUES ($1, 1, $2, $3, $4, $5, $6, $7)`,
          [rows[0]!.id, content.text, content.answers, content.correctIndex, content.source, licenseNote, now],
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
