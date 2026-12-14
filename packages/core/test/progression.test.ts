import { describe, expect, it } from 'vitest';
import {
  XP,
  FLAME_STAGES,
  MASTERY_TIERS,
  masteryTier,
  nextMasteryAt,
  STREAK,
  flameDays,
  flameStage,
  localHour,
  streakWeek,
  dayKey,
  levelFromXp,
  levelProgress,
  mergeStreaks,
  startOfDay,
  streakBonus,
  streakStatus,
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
  const state = (streakDays: number, lastPlayedOn: string | null, shields = 0, bridged: string[] = []) => ({ streakDays, lastPlayedOn, shields, bridged });

  it('beginnt mit 1', () => {
    expect(updateStreak(state(0, null), '2026-03-10')).toEqual({ ...state(1, '2026-03-10'), firstOfDay: true });
  });

  it('zählt am Folgetag hoch, auch über Monats- und Jahresgrenzen', () => {
    expect(updateStreak(state(4, '2026-03-09'), '2026-03-10').streakDays).toBe(5);
    expect(updateStreak(state(2, '2026-02-28'), '2026-03-01').streakDays).toBe(3);
    expect(updateStreak(state(9, '2025-12-31'), '2026-01-01').streakDays).toBe(10);
  });

  it('bleibt am selben Tag gleich und gibt keinen zweiten Bonus', () => {
    expect(updateStreak(state(3, '2026-03-10', 1), '2026-03-10')).toEqual({ ...state(3, '2026-03-10', 1), firstOfDay: false });
  });

  it('beginnt nach einer Lücke ohne Schutztage neu', () => {
    expect(updateStreak(state(8, '2026-03-08'), '2026-03-10').streakDays).toBe(1);
  });

  it('gibt je 7 Serientage einen Schutztag, höchstens 2', () => {
    expect([STREAK.daysPerShield, STREAK.maxShields]).toEqual([7, 2]);
    expect(updateStreak(state(5, '2026-03-09'), '2026-03-10').shields).toBe(0);
    expect(updateStreak(state(6, '2026-03-09'), '2026-03-10').shields).toBe(1);
    expect(updateStreak(state(13, '2026-03-09', 1), '2026-03-10').shields).toBe(2);
    expect(updateStreak(state(20, '2026-03-09', 2), '2026-03-10').shields).toBe(2);
  });

  it('überbrückt verpasste Tage mit Schutztagen, ohne sie mitzuzählen', () => {
    expect(updateStreak(state(8, '2026-03-08', 2), '2026-03-10')).toMatchObject({ streakDays: 9, shields: 1 });
    expect(updateStreak(state(8, '2026-03-07', 2), '2026-03-10')).toMatchObject({ streakDays: 9, shields: 0 });
  });

  it('beginnt neu und ohne Vorrat, wenn die Schutztage nicht reichen', () => {
    expect(updateStreak(state(20, '2026-03-06', 2), '2026-03-10')).toMatchObject({ streakDays: 1, shields: 0 });
  });

  it('lässt die Serie unverändert, wenn die Uhr zurückgeht', () => {
    expect(updateStreak(state(5, '2026-03-11', 1), '2026-03-10')).toEqual({ ...state(5, '2026-03-11', 1), firstOfDay: false });
  });

  it('zeigt eine gerissene Serie als 0', () => {
    const s = state(6, '2026-03-08');
    expect(streakStatus(s, '2026-03-08').streakDays).toBe(6);
    expect(streakStatus(s, '2026-03-09').streakDays).toBe(6); // heute noch nicht gespielt, Serie lebt noch
    expect(streakStatus(s, '2026-03-10')).toEqual({ streakDays: 0, shields: 0, bridgedDays: 0 });
    expect(streakStatus(state(0, null), '2026-03-10').streakDays).toBe(0);
  });

  it('zeigt, was nach den verpassten Tagen noch an Schutztagen bleibt', () => {
    const s = state(9, '2026-03-08', 2);
    expect(streakStatus(s, '2026-03-09')).toEqual({ streakDays: 9, shields: 2, bridgedDays: 0 });
    expect(streakStatus(s, '2026-03-10')).toEqual({ streakDays: 9, shields: 1, bridgedDays: 1 });
    expect(streakStatus(s, '2026-03-11')).toEqual({ streakDays: 9, shields: 0, bridgedDays: 2 });
    expect(streakStatus(s, '2026-03-12')).toEqual({ streakDays: 0, shields: 0, bridgedDays: 0 });
  });
});

describe('Wochenleiste, längste Serie und Flamme', () => {
  const state = (streakDays: number, lastPlayedOn: string | null, shields = 0, bridged: string[] = []) => ({ streakDays, lastPlayedOn, shields, bridged });
  /** 2026-03-15 ist ein Sonntag, die Woche beginnt am 9. */
  const kinds = (s: ReturnType<typeof state>, today = '2026-03-15') => streakWeek(s, today).map((d) => d.kind);

  it('merkt sich die überbrückten Tage und vergisst sie mit der Serie', () => {
    expect(updateStreak(state(8, '2026-03-07', 2), '2026-03-10').bridged).toEqual(['2026-03-08', '2026-03-09']);
    expect(updateStreak(state(9, '2026-03-10', 1, ['2026-02-01', '2026-03-09']), '2026-03-11').bridged).toEqual(['2026-03-09']);
    expect(updateStreak(state(9, '2026-03-01', 0, ['2026-02-28']), '2026-03-10').bridged).toEqual([]);
  });

  it('zeigt die Woche ab Montag: gespielt, überbrückt, heute offen', () => {
    const s = state(12, '2026-03-14', 0, ['2026-03-13']);
    expect(streakWeek(s, '2026-03-15').map((d) => d.date)[0]).toBe('2026-03-09');
    expect(kinds(s)).toEqual(['played', 'played', 'played', 'played', 'bridged', 'played', 'open']);
    expect(kinds(state(13, '2026-03-15', 0, ['2026-03-13']))[6]).toBe('played');
  });

  it('zeigt verpasste, noch nicht eingelöste Tage als überbrückt und Kommendes als offen', () => {
    expect(kinds(state(3, '2026-03-09', 1), '2026-03-11')).toEqual(['played', 'bridged', 'open', 'future', 'future', 'future', 'future']);
  });

  it('zählt nur so viele Tage als gespielt, wie die Serie lang ist', () => {
    expect(kinds(state(2, '2026-03-14'))).toEqual(['none', 'none', 'none', 'none', 'played', 'played', 'open']);
  });

  it('zeigt die Flamme ab 7 Tagen in vier Stufen', () => {
    expect([...FLAME_STAGES]).toEqual([7, 30, 100, 365]);
    expect([0, 6, 7, 29, 30, 100, 364, 365, 900].map(flameStage)).toEqual([0, 0, 1, 1, 2, 3, 3, 4, 4]);
    expect([6, 7].map(flameDays)).toEqual([0, 7]);
  });

  it('kennt die Stunde in der Zeitzone, auch im Sommer', () => {
    expect(localHour(new Date('2026-01-10T18:00:00Z'), 'Europe/Berlin')).toBe(19);
    expect(localHour(new Date('2026-07-10T17:00:00Z'), 'Europe/Berlin')).toBe(19);
    expect(localHour(new Date('2026-01-10T23:00:00Z'), 'Europe/Berlin')).toBe(0);
  });
});

describe('Serien zweier Konten zusammenführen', () => {
  const state = (streakDays: number, lastPlayedOn: string | null, shields = 0, bridged: string[] = []) => ({ streakDays, lastPlayedOn, shields, bridged });
  const TODAY = '2026-03-10';
  /** Das Ergebnis hängt nicht davon ab, welches Konto zuerst genannt wird. */
  const merged = (a: ReturnType<typeof state>, b: ReturnType<typeof state>) => {
    expect(mergeStreaks(b, a, TODAY)).toEqual(mergeStreaks(a, b, TODAY));
    return mergeStreaks(a, b, TODAY);
  };

  it('lässt eine gerissene Serie nicht wieder aufleben', () => {
    expect(merged(state(30, '2025-09-01', 2), state(1, TODAY))).toEqual(state(1, TODAY));
  });

  it('nimmt von zwei lebenden Serien die längere samt ihrem Vorrat', () => {
    expect(merged(state(30, TODAY, 1), state(4, TODAY, 2))).toEqual(state(30, TODAY, 1));
    expect(merged(state(30, '2026-03-09', 0), state(4, '2026-03-09', 2))).toEqual(state(30, '2026-03-09', 0));
  });

  it('zählt einen Tag mit, an dem nur mit dem anderen Konto geantwortet wurde', () => {
    expect(merged(state(30, '2026-03-09'), state(1, TODAY))).toEqual(state(31, TODAY));
    // Dabei gelten die Regeln der Serie: verdienter und eingelöster Schutztag.
    expect(merged(state(13, '2026-03-09'), state(1, TODAY))).toEqual(state(14, TODAY, 1));
    expect(merged(state(30, '2026-03-08', 1), state(1, TODAY))).toEqual(state(31, TODAY, 0, ['2026-03-09']));
  });

  it('behält von zwei gerissenen die jüngere', () => {
    expect(merged(state(30, '2025-09-01'), state(3, '2026-02-01'))).toEqual(state(3, '2026-02-01'));
    expect(merged(state(0, null), state(3, '2026-02-01'))).toEqual(state(3, '2026-02-01'));
  });

  it('übernimmt die einzige Serie', () => {
    expect(merged(state(0, null), state(5, '2026-03-09', 1))).toEqual(state(5, '2026-03-09', 1));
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

describe('Kategorie-Meisterschaft', () => {
  it('kennt Bronze, Silber und Gold bei 25, 100 und 300 richtigen Antworten', () => {
    expect([...MASTERY_TIERS]).toEqual([25, 100, 300]);
    expect([0, 24, 25, 99, 100, 299, 300, 900].map(masteryTier)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it('nennt die nächste Schwelle, nach Gold keine mehr', () => {
    expect([0, 25, 100, 299, 300].map(nextMasteryAt)).toEqual([25, 100, 300, 300, null]);
  });
});
