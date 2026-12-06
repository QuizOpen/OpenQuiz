import { describe, expect, it } from 'vitest';
import {
  XP,
  activeStreak,
  dayKey,
  levelFromXp,
  levelProgress,
  startOfDay,
  streakBonus,
  updateStreak,
  weekStart,
  xpForGame,
  xpForLevel,
} from '../src';

describe('XP', () => {
  it('vergibt XP nach Ergebnis', () => {
    expect(xpForGame('win', false)).toBe(30);
    expect(xpForGame('draw', false)).toBe(20);
    expect(xpForGame('loss', false)).toBe(10);
  });

  it('belohnt Aufgabe und Verfall nur für den Verbleibenden', () => {
    expect(xpForGame('win', true)).toBe(20);
    expect(xpForGame('loss', true)).toBe(0);
  });

  it('deckelt den Serienbonus bei sieben Tagen', () => {
    expect(streakBonus(0)).toBe(0);
    expect(streakBonus(3)).toBe(6);
    expect(streakBonus(7)).toBe(14);
    expect(streakBonus(30)).toBe(14);
    expect(XP.contributionAccepted).toBeGreaterThan(XP.win);
  });
});

describe('Level', () => {
  it('beginnt Level n bei 50·(n-1)²', () => {
    expect([1, 2, 3, 4, 5].map(xpForLevel)).toEqual([0, 50, 200, 450, 800]);
  });

  it('leitet das Level aus den XP ab, auch an den Grenzen', () => {
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(49)).toBe(1);
    expect(levelFromXp(50)).toBe(2);
    expect(levelFromXp(199)).toBe(2);
    expect(levelFromXp(200)).toBe(3);
    expect(levelFromXp(-10)).toBe(1);
  });

  it('ist über alle Grenzen konsistent', () => {
    for (let level = 1; level < 50; level++) {
      expect(levelFromXp(xpForLevel(level))).toBe(level);
      expect(levelFromXp(xpForLevel(level + 1) - 1)).toBe(level);
    }
  });

  it('berechnet den Fortschritt im Level', () => {
    expect(levelProgress(125)).toEqual({ level: 2, xp: 125, into: 75, span: 150, fraction: 0.5 });
    expect(levelProgress(0)).toMatchObject({ level: 1, into: 0, span: 50, fraction: 0 });
  });
});

describe('Serien', () => {
  it('beginnt mit 1', () => {
    expect(updateStreak({ streakDays: 0, lastPlayedOn: null }, '2026-03-10')).toEqual({
      streakDays: 1,
      lastPlayedOn: '2026-03-10',
      firstOfDay: true,
    });
  });

  it('zählt am Folgetag hoch, auch über Monats- und Jahresgrenzen', () => {
    expect(updateStreak({ streakDays: 4, lastPlayedOn: '2026-03-09' }, '2026-03-10').streakDays).toBe(5);
    expect(updateStreak({ streakDays: 2, lastPlayedOn: '2026-02-28' }, '2026-03-01').streakDays).toBe(3);
    expect(updateStreak({ streakDays: 9, lastPlayedOn: '2025-12-31' }, '2026-01-01').streakDays).toBe(10);
  });

  it('bleibt am selben Tag gleich und gibt keinen zweiten Bonus', () => {
    const s = updateStreak({ streakDays: 3, lastPlayedOn: '2026-03-10' }, '2026-03-10');
    expect(s).toEqual({ streakDays: 3, lastPlayedOn: '2026-03-10', firstOfDay: false });
  });

  it('beginnt nach einer Lücke von 2+ Tagen neu', () => {
    expect(updateStreak({ streakDays: 8, lastPlayedOn: '2026-03-08' }, '2026-03-10').streakDays).toBe(1);
  });

  it('zeigt eine gerissene Serie als 0', () => {
    const s = { streakDays: 6, lastPlayedOn: '2026-03-08' };
    expect(activeStreak(s, '2026-03-08')).toBe(6);
    expect(activeStreak(s, '2026-03-09')).toBe(6); // heute noch nicht gespielt, Serie lebt noch
    expect(activeStreak(s, '2026-03-10')).toBe(0);
    expect(activeStreak({ streakDays: 0, lastPlayedOn: null }, '2026-03-10')).toBe(0);
  });
});

describe('Zeitzonen und Wochen', () => {
  it('rechnet Tage in der Zeitzone, nicht in UTC', () => {
    const late = new Date('2026-03-10T23:30:00Z'); // 00:30 Uhr am 11. in Berlin
    expect(dayKey(late, 'Europe/Berlin')).toBe('2026-03-11');
    expect(dayKey(late, 'UTC')).toBe('2026-03-10');
  });

  it('findet den Tagesbeginn, auch an Sommerzeitwechseln', () => {
    expect(startOfDay('2026-01-15', 'Europe/Berlin').toISOString()).toBe('2026-01-14T23:00:00.000Z');
    expect(startOfDay('2026-07-15', 'Europe/Berlin').toISOString()).toBe('2026-07-14T22:00:00.000Z');
    expect(startOfDay('2026-03-29', 'Europe/Berlin').toISOString()).toBe('2026-03-28T23:00:00.000Z'); // Umstellung nachts
    expect(startOfDay('2026-03-30', 'Europe/Berlin').toISOString()).toBe('2026-03-29T22:00:00.000Z');
  });

  it('beginnt die Woche montags um 0 Uhr Ortszeit', () => {
    // Mittwoch, 11. März 2026 → Montag, 9. März 2026
    expect(weekStart(new Date('2026-03-11T12:00:00Z'), 'Europe/Berlin').toISOString()).toBe('2026-03-08T23:00:00.000Z');
    // Montag früh um 00:30 Berlin gehört schon zur neuen Woche, UTC wäre noch Sonntag.
    expect(weekStart(new Date('2026-03-08T23:30:00Z'), 'Europe/Berlin').toISOString()).toBe('2026-03-08T23:00:00.000Z');
    // Sonntag 23:30 Berlin gehört noch zur alten Woche.
    expect(weekStart(new Date('2026-03-08T22:30:00Z'), 'Europe/Berlin').toISOString()).toBe('2026-03-01T23:00:00.000Z');
  });

  it('rechnet auch über die Sommerzeitumstellung korrekt', () => {
    // Mittwoch, 1. April 2026 (Sommerzeit) → Montag, 30. März 2026 0 Uhr = 29.3. 22:00 UTC
    expect(weekStart(new Date('2026-04-01T10:00:00Z'), 'Europe/Berlin').toISOString()).toBe('2026-03-29T22:00:00.000Z');
  });
});
