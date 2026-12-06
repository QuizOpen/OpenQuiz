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
export const LEADERBOARD_MIN_GAMES = 10;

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

// --- Tage und Serien -----------------------------------------------------------

/** Kalendertag (YYYY-MM-DD) eines Zeitpunkts in der angegebenen Zeitzone. */
export function dayKey(date: Date | number, timeZone: string = DEFAULT_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

const dayNumber = (key: string): number => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

export interface StreakState {
  streakDays: number;
  lastPlayedOn: string | null;
}

/**
 * Aktualisiert die Serie, wenn heute eine Partie beendet wurde.
 * Am selben Tag bleibt sie gleich, am Folgetag steigt sie, sonst beginnt sie bei 1.
 * `firstOfDay` zeigt an, ob für heute noch kein Tagesbonus vergeben wurde.
 */
export function updateStreak(state: StreakState, today: string): StreakState & { firstOfDay: boolean } {
  if (state.lastPlayedOn === today) return { ...state, firstOfDay: false };
  if (state.lastPlayedOn !== null && dayNumber(today) - dayNumber(state.lastPlayedOn) === 1) {
    return { streakDays: state.streakDays + 1, lastPlayedOn: today, firstOfDay: true };
  }
  return { streakDays: 1, lastPlayedOn: today, firstOfDay: true };
}

/** Wird die Serie zum Anzeigen noch gewertet? Sie reißt, wenn gestern keine Partie war. */
export function activeStreak(state: StreakState, today: string): number {
  if (state.lastPlayedOn === null) return 0;
  const gap = dayNumber(today) - dayNumber(state.lastPlayedOn);
  return gap <= 1 ? state.streakDays : 0;
}

// --- Wochen ----------------------------------------------------------------------

function offsetMinutes(at: number, timeZone: string): number {
  const part = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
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
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(now);
  const sinceMonday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(weekday);
  const monday = new Date((dayNumber(key) - sinceMonday) * 86_400_000).toISOString().slice(0, 10);
  return startOfDay(monday, timeZone);
}
