import { describe, expect, it } from 'vitest';
import { isAndroidPlayer, offersPlayApp } from '../src/lib/play-store';

const chrome = (device: string) => `Mozilla/5.0 (Linux; ${device}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36`;

describe('offersPlayApp', () => {
  it('gilt nur für die Instanz, mit der sich die App verbindet', () => {
    expect(offersPlayApp('www.openquiz.de', 'https://www.openquiz.de')).toBe(true);
    expect(offersPlayApp('openquiz.de', 'https://www.openquiz.de')).toBe(true);
    expect(offersPlayApp('quiz.example.org', 'https://www.openquiz.de')).toBe(false);
    expect(offersPlayApp('openquiz.de.example.org', 'https://www.openquiz.de')).toBe(false);
  });
});

describe('isAndroidPlayer', () => {
  it('erkennt Android, aber keine Suchmaschinen', () => {
    expect(isAndroidPlayer(chrome('Android 10; K'))).toBe(true);
    expect(isAndroidPlayer('Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0')).toBe(true);
    expect(isAndroidPlayer(`${chrome('Android 6.0.1; Nexus 5X Build/MMB29P')} (compatible; Googlebot/2.1)`)).toBe(false);
    expect(isAndroidPlayer('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Version/19.0 Mobile/15E148 Safari/604.1')).toBe(false);
    expect(isAndroidPlayer('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe(false);
  });
});
