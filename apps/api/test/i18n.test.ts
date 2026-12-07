import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { pickLanguage, translateMessage } from '../src/i18n';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const SOURCES = ['packages/server/src', 'apps/api/src'];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : path.endsWith('.ts') ? [path] : [];
  });
}

/**
 * Alle Meldungen, die als `new XyzError('code', 'Meldung')` geworfen werden; das sind die, die Nutzer sehen.
 * Eingesetzte Werte (`${n}`) werden durch 7 ersetzt, damit die Muster in EN_PATTERNS greifen können.
 */
function thrownMessages(): { file: string; message: string }[] {
  const re = /new [A-Z]\w*Error\(\s*'[a-z_]+',\s*(['`])((?:(?!\1)[^\\]|\\.)*)\1/g;
  return SOURCES.flatMap((dir) => sourceFiles(join(ROOT, dir))).flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(re)].map((m) => ({
      file: file.slice(ROOT.length),
      message: m[2]!.replace(/\$\{[^}]*\}/g, '7'),
    })),
  );
}

describe('Übersetzung der Fehlermeldungen', () => {
  it('findet die geworfenen Meldungen', () => {
    // Schutz gegen einen Suchausdruck, der nach einem Umbau nichts mehr findet.
    expect(thrownMessages().length).toBeGreaterThan(50);
  });

  it('hat für jede geworfene Meldung eine englische Fassung', () => {
    const missing = thrownMessages()
      .filter(({ message }) => translateMessage(message, 'en') === message)
      .map(({ file, message }) => `${file}: ${message}`);
    expect(missing, 'Übersetzung in apps/api/src/i18n.ts (EN oder EN_PATTERNS) ergänzen').toEqual([]);
  });

  it('lässt deutsche Meldungen für deutsche Clients unverändert', () => {
    expect(translateMessage('Partie nicht gefunden', 'de')).toBe('Partie nicht gefunden');
    expect(translateMessage('Partie nicht gefunden', 'en')).toBe('Game not found');
  });

  it('wählt die Sprache aus Accept-Language', () => {
    expect(pickLanguage('en-US,en;q=0.9,de;q=0.8')).toBe('en');
    expect(pickLanguage('fr-FR, de;q=0.5')).toBe('de');
    expect(pickLanguage(undefined)).toBe('de');
  });
});
