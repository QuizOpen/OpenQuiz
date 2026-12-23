import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IMAGE_FILE_PATTERN, MAX_IMAGE_BYTES } from '@openquiz/core';
import { checkImage, inspectWebp, validateContent, type ImportFile } from '../src/questions';

// Prüft alle mitgelieferten Fragendateien ohne Datenbank: so bleibt der Test auch bei Tausenden Fragen schnell.
const DIR = new URL('../../../data/questions/', import.meta.url);
const CATEGORIES = new Set(['geografie', 'geschichte', 'wissenschaft', 'natur', 'sport', 'kunst', 'musik', 'film', 'literatur', 'essen', 'technik', 'politik', 'bilderraetsel', 'schaetzen', 'reihenfolge', 'zoom']);
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const load = (name: string) => JSON.parse(readFileSync(new URL(name, DIR), 'utf8')) as ImportFile;
const IMAGES_DIR = new URL('../../../data/images/', import.meta.url);
const imageFiles = readdirSync(IMAGES_DIR).filter((f) => f !== 'README.md');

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
        const ordering = q.category === 'reihenfolge';
        if ((q.category === 'schaetzen') !== Boolean(q.estimate)) throw new Error('Regler und Kategorie passen nicht zusammen');
        if ((q.category === 'zoom') !== Boolean(q.image?.focus)) throw new Error('Einen Startpunkt haben genau die Zoomfragen');
        if (!ordering && !q.estimate && q.wrong?.length !== 3) throw new Error('Nicht genau 3 falsche Antworten');
        const answers = q.estimate ? [] : (q.order ?? [q.correct!, ...q.wrong!]);
        validateContent(
          { text: q.text, answers, correctIndex: 0, values: q.values, source: q.source, estimate: q.estimate },
          q.image ? checkImage(q.image) : null,
          ordering,
        );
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
        const key = `${file.language}|${q.text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()}|${q.image?.file ?? ''}|${q.order ? [...q.order].sort().join('|').toLowerCase() : ''}`;
        if (seen.has(key)) dupes.push(`${name}: ${q.text} (auch in ${seen.get(key)})`);
        else seen.set(key, name);
      }
    }
    expect(dupes).toEqual([]);
  });
});

describe('Markenlogos im Bilderrätsel', () => {
  it('bieten keine Teilantwort an („Adobe“ neben „Adobe Photoshop“)', () => {
    const words = (name: string) => ` ${name.toLowerCase().match(/[\p{L}\p{N}]+/gu)!.join(' ')} `;
    const partial = ['de-logos.json', 'en-logos.json'].flatMap((file) =>
      (JSON.parse(readFileSync(new URL(file, DIR), 'utf8')) as ImportFile).questions.flatMap((q) => {
        const correct = words(q.correct!);
        return q.wrong!.filter((w) => correct.includes(words(w)) || words(w).includes(correct)).map((w) => `${file}: ${q.correct} / ${w}`);
      }),
    );
    expect(partial).toEqual([]);
  });
});

describe('Kunstwerke im Bilderrätsel', () => {
  it.each([
    ['de', 'Wie heißt dieses Kunstwerk?'],
    ['en', 'What is the title of this work of art?'],
  ])('%s: 60 % der Fragen fragen nach dem Titel', (language, titleQuestion) => {
    const { questions } = load(`${language}-gemaelde.json`);
    expect(questions.filter((q) => q.text === titleQuestion)).toHaveLength(Math.round(0.6 * questions.length));
  });
});

describe('Mitgelieferte Bilder', () => {
  const used = files.flatMap((name) => load(name).questions.flatMap((q) => (q.image ? [q.image] : [])));

  it('passen zu den Regeln in data/images/README.md', () => {
    const problems: string[] = [];
    for (const name of imageFiles) {
      const bytes = readFileSync(new URL(name, IMAGES_DIR));
      const info = inspectWebp(bytes);
      if (!IMAGE_FILE_PATTERN.test(name) || !name.startsWith(createHash('sha256').update(bytes).digest('hex').slice(0, 32))) {
        problems.push(`${name}: Name folgt nicht aus dem Inhalt`);
      }
      if (bytes.length > MAX_IMAGE_BYTES) problems.push(`${name}: größer als ${MAX_IMAGE_BYTES} Byte`);
      if (!info) problems.push(`${name}: keine lesbare WebP-Datei`);
      if (info?.hasMetadata) problems.push(`${name}: enthält EXIF- oder XMP-Angaben`);
      const entries = used.filter((image) => image.file === name);
      if (!entries.length) problems.push(`${name}: gehört zu keiner Frage`);
      if (info && entries.some((image) => image.width !== info.width || image.height !== info.height)) {
        problems.push(`${name}: in den Fragen stehen andere Maße als ${info.width}×${info.height}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('sind alle vorhanden', () => {
    expect(used.map((image) => image.file).filter((file) => !imageFiles.includes(file))).toEqual([]);
  });
});
