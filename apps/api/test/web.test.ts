import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Hono } from 'hono';
import { afterAll, describe, expect, it } from 'vitest';
import { INFO_PAGES, serveInfo } from '../src/info';
import { serveWeb } from '../src/web';

const dist = mkdtempSync(join(tmpdir(), 'openquiz-web-'));
writeFileSync(join(dist, 'index.html'), '<!doctype html><html><head><title>OpenQuiz</title></head><body></body></html>');
writeFileSync(join(dist, 'icon.svg'), '<svg/>');
afterAll(() => rmSync(dist, { recursive: true, force: true }));

const app = new Hono();
serveInfo(app, 'https://quiz.example/');
serveWeb(app, dist, 'https://quiz.example/');

describe('Auslieferung der Weboberfläche', () => {
  it('ergänzt die Startseite um die Angaben für Suchmaschinen', async () => {
    const res = await app.request('/');
    const html = await res.text();
    expect(res.headers.get('x-robots-tag')).toBeNull();
    expect(html).toContain('<link rel="canonical" href="https://quiz.example/" />');
    expect(html).toContain('<meta property="og:image" content="https://quiz.example/og-image.jpg" />');
    expect(html).toContain('"@type":"WebSite"');
  });

  it('hält Einladungslinks und andere Seiten aus dem Index, mit Linkvorschau', async () => {
    const res = await app.request('/join/abc123');
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(html).toContain('og:image');
    expect(html).not.toContain('canonical');
  });

  it('lässt das Impressum im Index', async () => {
    expect((await app.request('/impressum')).headers.get('x-robots-tag')).toBeNull();
  });

  it('liefert robots.txt und sitemap.xml mit der Adresse der Instanz', async () => {
    const robots = await app.request('/robots.txt');
    expect(robots.headers.get('content-type')).toContain('text/plain');
    expect(await robots.text()).toContain('Sitemap: https://quiz.example/sitemap.xml');
    const sitemap = await app.request('/sitemap.xml');
    expect(sitemap.headers.get('content-type')).toContain('application/xml');
    const xml = await sitemap.text();
    for (const path of ['/', '/spielregeln', '/en/rules']) expect(xml).toContain(`<loc>https://quiz.example${path}</loc>`);
  });

  it('liefert vorhandene Dateien unverändert aus', async () => {
    expect(await (await app.request('/icon.svg')).text()).toBe('<svg/>');
  });
});

describe('Infoseiten', () => {
  it('liefern fertiges HTML je Sprache mit Verweisen aufeinander', async () => {
    for (const [path, lang, heading] of [
      ['/spielregeln', 'de', 'Spielregeln und Funktionen</h1>'],
      ['/en/rules', 'en', 'rules and features</h1>'],
    ]) {
      const res = await app.request(path!);
      const html = await res.text();
      expect(res.headers.get('x-robots-tag')).toBeNull();
      expect(html).toContain(`<html lang="${lang}">`);
      expect(html).toContain(heading);
      expect(html).toContain(`<link rel="canonical" href="https://quiz.example${path}" />`);
      expect(html).toContain('hreflang="de" href="https://quiz.example/spielregeln"');
      expect(html).toContain('hreflang="en" href="https://quiz.example/en/rules"');
    }
  });

  it('liefern Stylesheet und jeden verwendeten Screenshot aus', async () => {
    const used = new Set(['/info/info.css']);
    for (const { path } of INFO_PAGES) {
      const html = await (await app.request(path)).text();
      for (const [, src] of html.matchAll(/(?:src|href)="(\/info\/[^"]+)"/g)) used.add(src!);
    }
    expect(used.size).toBeGreaterThan(5);
    for (const url of used) expect((await app.request(url)).headers.get('content-type'), url).toMatch(/^(text\/css|image\/png)/);
  });
});
