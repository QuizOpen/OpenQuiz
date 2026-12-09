import { describe, expect, it } from 'vitest';
import { appPathForLink } from '../src/lib/app-link';

describe('Anmeldelink in der App', () => {
  it('übernimmt den Token des Links aus der E-Mail', () => {
    expect(appPathForLink('https://www.openquiz.de/login/verify?token=abc')).toBe('/login/verify?token=abc');
  });

  it('kodiert Sonderzeichen im Token neu', () => {
    expect(appPathForLink('https://www.openquiz.de/login/verify?token=a%2Bb%26c')).toBe('/login/verify?token=a%2Bb%26c');
  });

  it('ignoriert andere Pfade, fehlende Token und kaputte Adressen', () => {
    expect(appPathForLink('https://www.openquiz.de/game/123?token=abc')).toBeNull();
    expect(appPathForLink('https://www.openquiz.de/login/verify')).toBeNull();
    expect(appPathForLink('https://www.openquiz.de/login/verify?token=')).toBeNull();
    expect(appPathForLink('kein link')).toBeNull();
  });
});
