import { describe, expect, it } from 'vitest';
import { estimateOff, estimateStart, formatEstimate } from '../src/lib/estimate';

describe('Anzeige der Schätzfragen', () => {
  it('schreibt Jahreszahlen ohne Tausendertrennung und Mengen mit', () => {
    expect(formatEstimate(1969, { unit: null, step: 1 }, 'de')).toBe('1969');
    expect(formatEstimate(8850, { unit: 'm', step: 10 }, 'de')).toBe('8.850 m');
    expect(formatEstimate(8850, { unit: 'm', step: 10 }, 'en')).toBe('8,850 m');
  });

  it('zeigt so viele Nachkommastellen wie der Regler', () => {
    expect(formatEstimate(2, { unit: 'kg', step: 0.1 }, 'de')).toBe('2,0 kg');
    expect(formatEstimate(45.93, { unit: 'g', step: 0.5 }, 'de')).toBe('45,93 g');
  });

  it('rechnet Abstände ohne Rundungsreste', () => {
    expect(estimateOff(8.7, 8.8)).toBe(0.1);
  });

  it('stellt den unbewegten Regler in die Mitte', () => {
    expect(estimateStart({ min: 1000, max: 1300, step: 2, unit: null })).toBe(1150);
  });
});
