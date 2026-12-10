import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveStatic } from '@hono/node-server/serve-static';
import type { Env, Hono } from 'hono';
import { shareTags } from './share';

/** Infoseiten je Sprache: Spielregeln und Funktionen als fertiges HTML, ohne die App. */
export const INFO_PAGES = [
  { path: '/spielregeln', lang: 'de', file: 'spielregeln.html' },
  { path: '/en/rules', lang: 'en', file: 'rules.html' },
];

const PAGES_DIR = fileURLToPath(new URL('../../web/info', import.meta.url));
// Dieselben Bilder wie im README; das Dockerfile nimmt sie mit.
const SCREENSHOTS_DIR = fileURLToPath(new URL('../../../docs/screenshots', import.meta.url));

/**
 * Liefert die Infoseiten, ihr Stylesheet und die Screenshots aus. Muss vor `serveWeb` stehen, sonst antwortet
 * dessen Fallback mit der App. Läuft auch ohne Web-Build, damit Vite in der Entwicklung dorthin weiterleiten kann.
 */
export function serveInfo<E extends Env>(app: Hono<E>, baseUrl: string) {
  const origin = new URL(baseUrl).origin;
  const alternates = [
    ...INFO_PAGES.map((p) => ({ lang: p.lang, path: p.path })),
    // Für alle anderen Sprachen die englische Fassung.
    { lang: 'x-default', path: '/en/rules' },
  ]
    .map((a) => `<link rel="alternate" hreflang="${a.lang}" href="${origin}${a.path}" />`)
    .join('\n    ');

  for (const { path, file } of INFO_PAGES) {
    const tags = `<link rel="canonical" href="${origin}${path}" />
    ${alternates}
    <meta property="og:url" content="${origin}${path}" />
    ${shareTags(origin)}`;
    const html = readFileSync(resolve(PAGES_DIR, file), 'utf8').replace('</head>', () => `  ${tags}\n  </head>`);
    app.get(path, (c) => c.html(html));
  }

  app.get('/info/info.css', serveStatic({ path: resolve(PAGES_DIR, 'info.css') }));
  app.get(
    '/info/screenshots/:file{(en/)?[a-z0-9-]+\\.png}',
    serveStatic({ root: SCREENSHOTS_DIR, rewriteRequestPath: (p) => p.replace('/info/screenshots', '') }),
  );
}
