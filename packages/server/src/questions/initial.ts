import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Db } from '../db/types';
import { importQuestions, type ImportFile, type ImportResult } from './import';

export interface InitialImportFile extends ImportResult {
  file: string;
}

/**
 * Befüllt eine neue Datenbank mit allen Fragendateien aus `dir`; die Fragen sind sofort freigegeben.
 * Läuft nur, solange die Erstbefüllung nicht abgeschlossen ist: Bricht sie ab, setzt der nächste Aufruf fort
 * (bereits importierte Fragen werden übersprungen). Gibt `null` zurück, wenn nichts zu tun war.
 */
export async function importInitialQuestions(db: Db, dir: string): Promise<InitialImportFile[] | null> {
  const state = await db.query<{ finished_at: Date | null }>('SELECT finished_at FROM initial_question_import');
  if (state.rows[0]?.finished_at) return null;
  await db.query('INSERT INTO initial_question_import DEFAULT VALUES ON CONFLICT DO NOTHING');

  const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  const results: InitialImportFile[] = [];
  for (const file of files) {
    const content = JSON.parse(await readFile(join(dir, file), 'utf8')) as ImportFile;
    results.push({ file, ...(await importQuestions(db, content, { status: 'approved' })) });
  }
  await db.query('UPDATE initial_question_import SET finished_at = now()');
  return results;
}
