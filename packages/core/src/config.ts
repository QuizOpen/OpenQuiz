/**
 * Zentrale Spielkonstanten. Alle Werte kommen aus den Entscheidungen des
 * Design-Gesprächs und sind hier an einer Stelle gebündelt.
 */
export const GAME_CONFIG = {
  rounds: 6,
  questionsPerRound: 3,
  answersPerQuestion: 4,
  categoryChoices: 3,
  secondsPerQuestion: 20,
  /** Netzwerk-Toleranz, die der Server auf das Zeitlimit aufschlägt. */
  graceMs: 1500,
  /** Zoomfrage: Liegen zwei richtige Antworten weniger weit auseinander, bekommen beide den Punkt. */
  zoomTieMs: 500,
  /** Zoomfrage: So weit darf die gemeldete Zeit des Clients unter der Messung des Servers liegen (ADR 0007). */
  zoomClockToleranceMs: 2000,
  /** Zoomfrage: So lange weitet sich der Ausschnitt, danach steht das ganze Bild. */
  zoomSeconds: 15,
  /** Zoomfrage: Zu Beginn ist so viel vergrößert, also 1/6 der Breite und Höhe zu sehen. */
  zoomStartScale: 6,
  reminderAfterHours: 24,
  /** So lange war ein Spieler nicht da und sein Zug offen, bevor er daran erinnert wird. */
  idleReminderAfterHours: 12,
  forfeitAfterHours: 72,
  /** Kürzere Frist für Zufallspartien, solange nicht beide die erste Runde gespielt haben (ADR 0003). */
  randomStartLapseHours: 24,
  /** So lange vor dem Verfall wird der Spieler am Zug ein letztes Mal gewarnt. */
  lastCallBeforeForfeitHours: 4,
  /** So viele Partien darf ein Gast gleichzeitig haben (laufend oder wartend). */
  maxActiveGamesGuest: 5,
  /** Dasselbe mit per E-Mail verknüpftem Konto; Admins haben kein Limit. */
  maxActiveGamesRegistered: 30,
} as const;

export const ELO_CONFIG = {
  startRating: 1000,
  kFactor: 32,
} as const;

/** Schwellen für die automatische Freischaltung. Per Konfiguration überschreibbar. */
export interface RoleThresholds {
  author: { minGames: number; minAccountAgeDays: number };
  reviewer: { minAcceptedContributions: number; minAcceptanceRate: number };
}

export const DEFAULT_ROLE_THRESHOLDS: RoleThresholds = {
  author: { minGames: 15, minAccountAgeDays: 7 },
  reviewer: { minAcceptedContributions: 20, minAcceptanceRate: 0.8 },
};

export interface ReportConfig {
  /** Gast zählt erst ab so vielen gespielten Partien. */
  guestMinGames: number;
  guestWeight: number;
  registeredWeight: number;
  lockThreshold: number;
  /** Schutzfrist nach Freigabe durch einen Reviewer. */
  protectionDays: number;
  /** So viele Fragen kann ein Konto in 24 Stunden melden, damit niemand allein den Katalog leer sperrt. */
  maxReportsPerDay: number;
}

export const DEFAULT_REPORT_CONFIG: ReportConfig = {
  guestMinGames: 5,
  guestWeight: 1,
  registeredWeight: 2,
  lockThreshold: 4,
  protectionDays: 30,
  maxReportsPerDay: 10,
};
