import { describe, expect, it } from 'vitest';
import { pickLanguage } from '../src/i18n';

describe('Sprache des Clients', () => {
  it('wählt die Sprache aus Accept-Language', () => {
    expect(pickLanguage('en-US,en;q=0.9,de;q=0.8')).toBe('en');
    expect(pickLanguage('fr-FR, de;q=0.5')).toBe('de');
    expect(pickLanguage(undefined)).toBe('en');
    expect(pickLanguage('fr-FR, es;q=0.8')).toBe('en');
  });
});
