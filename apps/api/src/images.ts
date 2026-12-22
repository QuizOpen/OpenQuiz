import { fileURLToPath } from 'node:url';
import { serveStatic } from '@hono/node-server/serve-static';
import type { Env, Hono } from 'hono';

/** Bilder der Bildfragen aus dem Repository; das Dockerfile nimmt sie mit `data` mit. */
const IMAGES_DIR = fileURLToPath(new URL('../../../data/images', import.meta.url));

/**
 * Liefert die Bilder unter ihrem neutralen Namen (core `IMAGE_FILE_PATTERN`), nie von fremden Servern. Liegt außerhalb
 * von `/api`: Ein `<img>` meldet weder Fragetypen noch soll es eine Sitzung brauchen. Muss vor `serveWeb` stehen, sonst
 * antwortet dessen Fallback mit der App.
 */
export function serveImages<E extends Env>(app: Hono<E>, dir: string = IMAGES_DIR) {
  const route = '/images/:file{[0-9a-f]{32}\\.webp}';
  app.use(route, async (c, next) => {
    await next();
    if (!c.res.ok) return;
    // Der Name folgt aus dem Inhalt: Ein geändertes Bild bekommt einen neuen.
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Robots-Tag', 'noindex');
  });
  app.get(route, serveStatic({ root: dir, rewriteRequestPath: (p) => p.replace('/images', '') }));
  app.get('/images/*', (c) => c.notFound());
}
