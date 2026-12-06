import { describe, expect, it } from 'vitest';
import {
  protectionEnd,
  reportWeight,
  shouldLockQuestion,
  totalReportWeight,
  type Report,
} from '../src';

const DAY = 86_400_000;

const report = (reporterId: string, over: Partial<Report> = {}): Report => ({
  reporterId,
  reporterIsGuest: false,
  reporterGamesPlayed: 20,
  reason: 'wrong_answer',
  ...over,
});

describe('Gewicht einzelner Meldungen', () => {
  it('zählt gesicherte Konten doppelt', () => {
    expect(reportWeight(report('a'))).toBe(2);
  });

  it('zählt Gäste ab 5 Partien einfach', () => {
    expect(reportWeight(report('a', { reporterIsGuest: true, reporterGamesPlayed: 5 }))).toBe(1);
  });

  it('ignoriert Gäste mit weniger als 5 Partien', () => {
    expect(reportWeight(report('a', { reporterIsGuest: true, reporterGamesPlayed: 4 }))).toBe(0);
  });
});

describe('Sperre', () => {
  it('sperrt ab Gewicht 4', () => {
    expect(shouldLockQuestion([report('a'), report('b')], null, 0)).toBe(true);
    expect(shouldLockQuestion([report('a')], null, 0)).toBe(false);
  });

  it('braucht mehrere Gäste, aber nicht mehr als vier', () => {
    const guests = ['a', 'b', 'c', 'd'].map((id) => report(id, { reporterIsGuest: true }));
    expect(shouldLockQuestion(guests.slice(0, 3), null, 0)).toBe(false);
    expect(shouldLockQuestion(guests, null, 0)).toBe(true);
  });

  it('zählt jeden Melder nur einmal, auch bei vielen Meldungen', () => {
    const spam = Array.from({ length: 10 }, () => report('same'));
    expect(totalReportWeight(spam)).toBe(2);
    expect(shouldLockQuestion(spam, null, 0)).toBe(false);
  });

  it('übernimmt bei mehrfachen Meldungen desselben Melders das höchste Gewicht', () => {
    const mixed = [
      report('x', { reporterIsGuest: true, reporterGamesPlayed: 0 }),
      report('x', { reporterIsGuest: false }),
    ];
    expect(totalReportWeight(mixed)).toBe(2);
  });

  it('wartet die Schutzfrist nach einer Freigabe ab', () => {
    const reports = [report('a'), report('b'), report('c')];
    const until = protectionEnd(10 * DAY);
    expect(until).toBe(40 * DAY);
    expect(shouldLockQuestion(reports, until, 39 * DAY)).toBe(false);
    expect(shouldLockQuestion(reports, until, 40 * DAY)).toBe(true);
  });
});
