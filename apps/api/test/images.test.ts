import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Hono } from 'hono';
import { afterAll, describe, expect, it } from 'vitest';
import { serveImages } from '../src/images';

const dir = mkdtempSync(join(tmpdir(), 'oq-images-'));
const NAME = `${'a1'.repeat(16)}.webp`;
writeFileSync(join(dir, NAME), 'Bilddaten');
writeFileSync(join(dir, 'README.md'), 'Regeln');
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const app = new Hono();
serveImages(app, dir);
// Wie der Fallback von `serveWeb`: Er darf für Bildpfade nie antworten.
app.get('/*', (c) => c.html('<app>'));

describe('Bilder ausliefern', () => {
  it('liefert ein Bild als WebP, lange haltbar und nicht für Suchmaschinen', async () => {
    const res = await app.request(`/images/${NAME}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(res.headers.get('cache-control')).toContain('immutable');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(await res.text()).toBe('Bilddaten');
  });

  it.each([`/images/${'b2'.repeat(16)}.webp`, '/images/README.md', '/images/..%2Fimages.test.ts'])('antwortet auf %s mit 404', async (path) => {
    expect((await app.request(path)).status).toBe(404);
  });
});
