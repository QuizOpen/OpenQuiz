import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import type { Context, Env, Hono } from 'hono';
import { INFO_PAGES } from './info';
import { shareTags } from './share';

/** Seiten, die Suchmaschinen aufnehmen dürfen. Alles andere (Partien, Einladungslinks, Anmeldung) bleibt draußen. */
const INDEXABLE = new Set(['/', '/impressum', '/datenschutz']);

// /api/ bleibt erlaubt: Die Seite entsteht erst im Browser, ohne API sähe die Suchmaschine nur einen Verbindungsfehler.
const robotsTxt = (origin: string) => `User-agent: *
Allow: /

Sitemap: ${origin}/sitemap.xml
`;

const sitemapXml = (origin: string) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/', ...INFO_PAGES.map((p) => p.path)].map((path) => `  <url><loc>${origin}${path}</loc></url>`).join('\n')}
</urlset>
`;

/** Nur Startseite: maßgebliche Adresse und der Seitenname für die Suchergebnisse. */
const homeTags = (origin: string) => `<link rel="canonical" href="${origin}/" />
    <meta property="og:url" content="${origin}/" />
    <script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'OpenQuiz',
      url: `${origin}/`,
    })}</script>`;

/**
 * Liefert den gebauten Web-Client aus (Single-Page-App mit Fallback auf index.html), dazu robots.txt und sitemap.xml.
 * Angaben, die die öffentliche Adresse brauchen, kommen erst hier ins HTML: Derselbe Build läuft auf jeder Instanz
 * und in der Android-App. Titel und Beschreibung stehen in `apps/web/src/app.html`.
 */
export function serveWeb<E extends Env>(app: Hono<E>, webDist: string, baseUrl: string) {
  const origin = new URL(baseUrl).origin;
  const shell = readFileSync(resolve(webDist, 'index.html'), 'utf8');
  const withHead = (tags: string) => shell.replace('</head>', () => `  ${tags}\n  </head>`);
  const home = withHead(`${shareTags(origin)}\n    ${homeTags(origin)}`);
  const other = withHead(shareTags(origin));

  const page = (c: Context) => {
    if (!INDEXABLE.has(c.req.path)) c.header('X-Robots-Tag', 'noindex');
    return c.html(c.req.path === '/' ? home : other);
  };

  app.get('/robots.txt', (c) => c.text(robotsTxt(origin)));
  app.get('/sitemap.xml', (c) => c.body(sitemapXml(origin), 200, { 'content-type': 'application/xml; charset=utf-8' }));
  // Vor den statischen Dateien, sonst käme für diese Pfade die index.html ohne Ergänzungen.
  app.get('/', page);
  app.get('/index.html', page);
  app.use('/*', serveStatic({ root: webDist }));
  app.get('/*', page);
}
