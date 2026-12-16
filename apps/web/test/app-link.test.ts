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

describe('Einladungslink in der App', () => {
  it('führt zur Einladung', () => {
    expect(appPathForLink('https://www.openquiz.de/join/KmDVrGhm_Q9l')).toBe('/join/KmDVrGhm_Q9l');
    expect(appPathForLink('https://www.openquiz.de/join/ab-CD_12?utm_source=chat')).toBe('/join/ab-CD_12');
  });

  it('ignoriert Adressen ohne gültigen Code', () => {
    expect(appPathForLink('https://www.openquiz.de/join')).toBeNull();
    expect(appPathForLink('https://www.openquiz.de/join/')).toBeNull();
    expect(appPathForLink('https://www.openquiz.de/join/abc/def')).toBeNull();
    expect(appPathForLink('https://www.openquiz.de/join/..%2Flogin')).toBeNull();
  });
});

describe('Clublink in der App', () => {
  it('führt zum Beitritt', () => {
    expect(appPathForLink('https://www.openquiz.de/club/join/Qm4t9ZpA_b-1')).toBe('/club/join/Qm4t9ZpA_b-1');
  });

  it('ignoriert andere Club-Adressen', () => {
    expect(appPathForLink('https://www.openquiz.de/club/join/')).toBeNull();
    expect(appPathForLink('https://www.openquiz.de/club/1b4e28ba/manage')).toBeNull();
    expect(appPathForLink('https://www.openquiz.de/club/join/abc/def')).toBeNull();
  });
});

describe('Benachrichtigung in der App', () => {
  const id = '1b4e28ba-2fa1-11d2-883f-0016d3cca427';

  it('führt zur Partie', () => {
    expect(appPathForLink(`openquiz://game/${id}`)).toBe(`/game/${id}`);
  });

  it('führt bei einer Clubeinladung zur Startseite', () => {
    expect(appPathForLink('openquiz://invitations')).toBe('/');
    expect(appPathForLink('openquiz://invitations/../admin')).toBeNull();
  });

  it('ignoriert alles, was keine Partie-ID ist', () => {
    expect(appPathForLink('openquiz://game/../login')).toBeNull();
    expect(appPathForLink(`openquiz://game/${id}/forfeit`)).toBeNull();
    expect(appPathForLink(`openquiz://admin/${id}`)).toBeNull();
    expect(appPathForLink('openquiz://game/')).toBeNull();
  });
});
