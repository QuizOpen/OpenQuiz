import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateContent, type ImportFile } from '../src/questions';

// Prüft alle mitgelieferten Fragendateien ohne Datenbank: so bleibt der Test auch bei Tausenden Fragen schnell.
const DIR = new URL('../../../data/questions/', import.meta.url);
const CATEGORIES = new Set(['geografie', 'geschichte', 'wissenschaft', 'natur', 'sport', 'kunst', 'musik', 'film', 'literatur', 'essen', 'technik', 'politik']);
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));

describe('Mitgelieferte Fragendateien', () => {
  it.each(files)('%s ist gültig und vollständig lizenziert', (name) => {
    const file = JSON.parse(readFileSync(new URL(name, DIR), 'utf8')) as ImportFile;
    expect(['de', 'en']).toContain(file.language);
    expect(name.startsWith(`${file.language}-`)).toBe(true);
    expect(file.source).toBeTruthy();
    expect(file.license).toBeTruthy();
    const problems: string[] = [];
    for (const [i, q] of file.questions.entries()) {
      try {
        if (!CATEGORIES.has(q.category)) throw new Error(`Unbekannte Kategorie ${q.category}`);
        if (q.wrong.length !== 3) throw new Error('Nicht genau 3 falsche Antworten');
        validateContent({ text: q.text, answers: [q.correct, ...q.wrong], correctIndex: 0, difficulty: q.difficulty, source: q.source });
      } catch (err) {
        problems.push(`#${i} ${q.text}: ${(err as Error).message}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('enthält keine Frage doppelt (je Sprache, über alle Dateien)', () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const name of files) {
      const file = JSON.parse(readFileSync(new URL(name, DIR), 'utf8')) as ImportFile;
      for (const q of file.questions) {
        const key = `${file.language}|${q.text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()}`;
        if (seen.has(key)) dupes.push(`${name}: ${q.text} (auch in ${seen.get(key)})`);
        else seen.set(key, name);
      }
    }
    expect(dupes).toEqual([]);
  });
});
