/**
 * XP, Level, tägliche Serien und Wochenzeiträume.
 * Alles rein rechnerisch; Zeitzone und Uhrzeit kommen vom Aufrufer.
 */

export const XP = {
  win: 30,
  draw: 20,
  loss: 10,
  /** Gegner hat aufgegeben oder die Partie ist verfallen. */
  forfeitWin: 20,
  forfeitLoss: 0,
  contributionAccepted: 50,
  correctionAccepted: 20,
  /** Bonus pro Serientag, gedeckelt, einmal pro Tag bei der ersten beendeten Partie. */
  streakBonusPerDay: 2,
  streakBonusMaxDays: 7,
} as const;

/** Mindestanzahl Partien, bevor ein Spieler in Ranglisten erscheint. */
export const LEADERBOARD_MIN_GAMES = 3;

export const DEFAULT_TIME_ZONE = 'Europe/Berlin';

export type GameOutcome = 'win' | 'draw' | 'loss';

export function xpForGame(outcome: GameOutcome, forfeited: boolean): number {
  if (forfeited) return outcome === 'win' ? XP.forfeitWin : XP.forfeitLoss;
  return outcome === 'win' ? XP.win : outcome === 'draw' ? XP.draw : XP.loss;
}

export function streakBonus(streakDays: number): number {
  return Math.min(Math.max(streakDays, 0), XP.streakBonusMaxDays) * XP.streakBonusPerDay;
}

// --- Level -------------------------------------------------------------------

/** XP, ab der Level `n` beginnt: 0, 50, 200, 450, 800, ... */
export const xpForLevel = (level: number): number => 50 * (Math.max(level, 1) - 1) ** 2;

export const levelFromXp = (xp: number): number => Math.floor(Math.sqrt(Math.max(xp, 0) / 50)) + 1;

export interface LevelProgress {
  level: number;
  xp: number;
  /** XP seit Beginn des aktuellen Levels. */
  into: number;
  /** XP, die das aktuelle Level insgesamt umfasst. */
  span: number;
  fraction: number;
}

export function levelProgress(xp: number): LevelProgress {
  const level = levelFromXp(xp);
  const start = xpForLevel(level);
  const span = xpForLevel(level + 1) - start;
  const into = Math.max(xp, 0) - start;
  return { level, xp: Math.max(xp, 0), into, span, fraction: into / span };
}

// --- Kategorie-Meisterschaft ---------------------------------------------------

/** Kategorie-Meisterschaft: Stufe n (Bronze, Silber, Gold) gilt ab so vielen richtigen Antworten in der Kategorie. */
export const MASTERY_TIERS = [25, 100, 300] as const;

/** 0 ohne Meisterschaft, sonst 1 (Bronze) bis 3 (Gold). */
export const masteryTier = (correct: number): number => MASTERY_TIERS.filter((from) => correct >= from).length;

/** So viel XP bringt das Erreichen von Bronze, Silber und Gold, je Kategorie einmal. */
export const MASTERY_XP = [50, 100, 200] as const;

/** XP für das Erreichen der Stufe `tier` (1 bis 3). */
export const masteryXp = (tier: number): number => MASTERY_XP[tier - 1] ?? 0;

/** So viele richtige Antworten braucht die nächste Stufe; `null` mit Gold. */
export const nextMasteryAt = (correct: number): number | null => MASTERY_TIERS.find((from) => correct < from) ?? null;

// --- Tage und Serien -----------------------------------------------------------

const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * `Intl.DateTimeFormat` je Sprache, Zeitzone und Format nur einmal anlegen: Das Anlegen ist teuer, und diese
 * Funktionen laufen auf dem Server bei fast jeder Anfrage. `name` kennzeichnet das Format.
 */
function formatter(name: string, locale: string, timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${name}|${timeZone}`;
  let format = formatters.get(key);
  if (!format) formatters.set(key, (format = new Intl.DateTimeFormat(locale, { timeZone, ...options })));
  return format;
}

/** Stunde (0 bis 23) eines Zeitpunkts in der angegebenen Zeitzone. */
export function localHour(date: Date | number, timeZone: string = DEFAULT_TIME_ZONE): number {
  return Number(formatter('hour', 'en-GB', timeZone, { hour: '2-digit', hourCycle: 'h23' }).format(date));
}

/** Kalendertag (YYYY-MM-DD) eines Zeitpunkts in der angegebenen Zeitzone. */
export function dayKey(date: Date | number, timeZone: string = DEFAULT_TIME_ZONE): string {
  return formatter('day', 'en-CA', timeZone, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

const dayNumber = (key: string): number => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

export interface StreakState {
  streakDays: number;
  /** Letzter Tag, an dem der Spieler selbst eine Antwort gewählt hat. */
  lastPlayedOn: string | null;
  /** Schutztage auf Vorrat. */
  shields: number;
  /** Jüngere Tage der laufenden Serie, die ein Schutztag überbrückt hat (für die Wochenleiste). */
  bridged: string[];
}

export const STREAK = {
  /** Je so viele Serientage gibt es einen Schutztag. */
  daysPerShield: 7,
  maxShields: 2,
  /** Ab so vielen Tagen lohnt die Warnung, die Serie könne reißen. */
  warnFromDays: 3,
  /** Stunden (Zeitzone der Instanz), in denen gewarnt wird: ab der ersten, vor der zweiten. */
  warnFromHour: 19,
  warnUntilHour: 22,
} as const;

/** Die Flamme am Avatar: Stufe n gilt ab so vielen Serientagen. */
export const FLAME_STAGES = [7, 30, 100, 365] as const;

/** 0 ohne Flamme, sonst 1 bis 4. */
export const flameStage = (days: number): number => FLAME_STAGES.filter((from) => days >= from).length;

/** Die Länge, die andere sehen: nur so lange eine Flamme brennt. */
export const flameDays = (days: number): number => (flameStage(days) > 0 ? days : 0);

/** So weit zurück bleiben überbrückte Tage gespeichert; die Wochenleiste braucht höchstens eine Woche. */
const BRIDGED_KEPT_DAYS = 14;

const keyOfDay = (day: number): string => new Date(day * 86_400_000).toISOString().slice(0, 10);

/** Tage seit dem letzten Serientag, an denen nichts gewählt wurde; heute zählt nicht mit. */
const missedDays = (lastPlayedOn: string, today: string): number => Math.max(dayNumber(today) - dayNumber(lastPlayedOn) - 1, 0);

/**
 * Aktualisiert die Serie, wenn der Spieler heute eine Antwort gewählt hat.
 * Am selben Tag bleibt sie gleich, am Folgetag steigt sie. Verpasste Tage überbrücken Schutztage, ohne mitzuzählen;
 * reichen sie nicht, beginnt die Serie bei 1 und der Vorrat ist aufgebraucht.
 * `firstOfDay` zeigt an, ob für heute noch kein Tagesbonus vergeben wurde.
 */
export function updateStreak(state: StreakState, today: string): StreakState & { firstOfDay: boolean } {
  const { streakDays, lastPlayedOn, shields } = state;
  // Auch eine zurückgestellte Uhr oder Zeitzone ändert nichts.
  if (lastPlayedOn !== null && dayNumber(today) <= dayNumber(lastPlayedOn)) return { ...state, firstOfDay: false };
  const missed = lastPlayedOn === null ? 0 : missedDays(lastPlayedOn, today);
  if (lastPlayedOn === null || missed > shields) return { streakDays: 1, lastPlayedOn: today, shields: 0, bridged: [], firstOfDay: true };
  const days = streakDays + 1;
  const earned = days % STREAK.daysPerShield === 0 ? 1 : 0;
  const oldest = dayNumber(today) - BRIDGED_KEPT_DAYS;
  const covered = Array.from({ length: missed }, (_, i) => keyOfDay(dayNumber(lastPlayedOn) + 1 + i));
  return {
    streakDays: days,
    lastPlayedOn: today,
    shields: Math.min(shields - missed + earned, STREAK.maxShields),
    bridged: [...state.bridged, ...covered].filter((key) => dayNumber(key) > oldest),
    firstOfDay: true,
  };
}

export interface StreakStatus {
  /** 0, wenn die Serie gerissen ist. */
  streakDays: number;
  /** Vorrat nach Abzug der verpassten Tage. */
  shields: number;
  /** So viele verpasste Tage halten Schutztage gerade, seit dem letzten Serientag. */
  bridgedDays: number;
}

/** Die Serie zum Anzeigen: Sie lebt, solange die Schutztage die verpassten Tage decken. */
export function streakStatus(state: Pick<StreakState, 'streakDays' | 'lastPlayedOn' | 'shields'>, today: string): StreakStatus {
  const missed = state.lastPlayedOn === null ? 0 : missedDays(state.lastPlayedOn, today);
  if (state.lastPlayedOn === null || missed > state.shields) return { streakDays: 0, shields: 0, bridgedDays: 0 };
  return { streakDays: state.streakDays, shields: state.shields - missed, bridgedDays: missed };
}

/** `played`: selbst geantwortet, `bridged`: per Schutztag, `open`: heute noch nichts, `none`: keine Serie. */
export type StreakDayKind = 'played' | 'bridged' | 'open' | 'none' | 'future';

export interface StreakDay {
  date: string;
  kind: StreakDayKind;
}

/**
 * Die laufende Woche (Montag bis Sonntag) aus Sicht der Serie. Gespeichert sind nur Länge, letzter Tag und
 * überbrückte Tage: Gespielt sind rückwärts ab dem letzten Tag so viele nicht überbrückte Tage, wie die Serie lang ist.
 */
export function streakWeek(state: StreakState, today: string): StreakDay[] {
  const now = dayNumber(today);
  // Tag 0 (1970-01-01) war ein Donnerstag.
  const monday = now - ((now + 3) % 7);
  const bridged = new Set(state.bridged);
  const played = new Set<string>();
  const last = state.lastPlayedOn === null ? null : dayNumber(state.lastPlayedOn);
  for (let day = last ?? 0, left = last === null ? 0 : state.streakDays; left > 0 && day >= monday; day--) {
    if (bridged.has(keyOfDay(day))) continue;
    played.add(keyOfDay(day));
    left--;
  }
  const alive = streakStatus(state, today).streakDays > 0;

  return Array.from({ length: 7 }, (_, i) => {
    const day = monday + i;
    const date = keyOfDay(day);
    const kind: StreakDayKind =
      day > now ? 'future'
      : played.has(date) ? 'played'
      : day === now ? 'open'
      : bridged.has(date) || (alive && last !== null && day > last) ? 'bridged'
      : 'none';
    return { date, kind };
  });
}

/**
 * Die Serie nach dem Zusammenführen zweier Konten desselben Spielers. Länge und Vorrat stammen aus einer der beiden,
 * nie gemischt: aus der, die heute noch lebt, bei zweien aus der längeren; sind beide gerissen, aus der jüngeren.
 * Hat der Spieler danach noch mit dem anderen Konto geantwortet, zählt dieser Tag dazu.
 */
export function mergeStreaks(a: StreakState, b: StreakState, today: string): StreakState {
  const length = (s: StreakState) => streakStatus(s, today).streakDays;
  const day = (s: StreakState) => (s.lastPlayedOn === null ? -Infinity : dayNumber(s.lastPlayedOn));
  // Bei Gleichstand entscheiden letzter Tag und Vorrat, damit die Reihenfolge der Konten keine Rolle spielt.
  const order = length(a) - length(b) || day(a) - day(b) || a.shields - b.shields;
  const [kept, other] = order >= 0 ? [a, b] : [b, a];
  if (length(kept) === 0 || other.lastPlayedOn === null) return kept;
  const { firstOfDay, ...merged } = updateStreak(kept, other.lastPlayedOn);
  return merged;
}

// --- Wochen ----------------------------------------------------------------------

function offsetMinutes(at: number, timeZone: string): number {
  const part = formatter('offset', 'en-US', timeZone, { timeZoneName: 'longOffset' })
    .formatToParts(at)
    .find((p) => p.type === 'timeZoneName')?.value;
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(part ?? '');
  if (!m) return 0;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

/** Zeitpunkt, an dem der Kalendertag `key` in der Zeitzone beginnt (0 Uhr). */
export function startOfDay(key: string, timeZone: string = DEFAULT_TIME_ZONE): Date {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d);
  let result = guess - offsetMinutes(guess, timeZone) * 60_000;
  // Zweiter Durchgang, falls die Sommerzeit zwischen Raten und Ergebnis wechselt.
  result = guess - offsetMinutes(result, timeZone) * 60_000;
  return new Date(result);
}

/** Beginn der aktuellen Woche (Montag 0 Uhr) in der Zeitzone. */
export function weekStart(now: Date | number, timeZone: string = DEFAULT_TIME_ZONE): Date {
  const key = dayKey(now, timeZone);
  const weekday = formatter('weekday', 'en-US', timeZone, { weekday: 'short' }).format(now);
  const sinceMonday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(weekday);
  const monday = new Date((dayNumber(key) - sinceMonday) * 86_400_000).toISOString().slice(0, 10);
  return startOfDay(monday, timeZone);
}
