import { describe, expect, it } from 'vitest';
import { isBot } from '../src/lib/bot';

const chrome = (device: string) => `Mozilla/5.0 (Linux; ${device}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36`;

describe('isBot', () => {
  it('erkennt Suchmaschinen und Prüfwerkzeuge', () => {
    for (const ua of [
      `${chrome('Android 6.0.1; Nexus 5X Build/MMB29P')} (compatible; Googlebot/2.1; +http://www.google.com/bot.html)`,
      'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
      'Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)',
      'Mozilla/5.0 (compatible; Yahoo! Slurp; http://help.yahoo.com/help/us/ysearch/slurp)',
      `${chrome('Android 11; moto g power')} Chrome-Lighthouse`,
    ]) {
      expect(isBot(ua), ua).toBe(true);
    }
  });

  it('lässt Spieler durch, auch mit Handys von Cubot', () => {
    expect(isBot(chrome('Android 10; K'))).toBe(false);
    expect(isBot(chrome('Android 13; CUBOT KingKong 9'))).toBe(false);
    expect(isBot('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Version/19.0 Mobile/15E148 Safari/604.1')).toBe(false);
  });
});
