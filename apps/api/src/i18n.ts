/**
 * Sprache des Clients. Die Meldungen selbst stehen im Katalog in packages/server/src/messages.ts.
 */
import type { Language } from '@openquiz/server';

export type { Language };

/** Wählt die Sprache aus dem Accept-Language-Header (erste unterstützte Sprache gewinnt; sonst Englisch). */
export function pickLanguage(header: string | undefined | null): Language {
  if (!header) return 'en';
  const tags = header
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return { tag: tag!.toLowerCase(), q: q ? Number(q.slice(2)) || 0 : 1 };
    })
    .filter((t) => t.tag)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of tags) {
    if (tag.startsWith('de')) return 'de';
    if (tag.startsWith('en')) return 'en';
  }
  return 'en';
}
