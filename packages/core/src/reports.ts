import { DEFAULT_REPORT_CONFIG, type ReportConfig } from './config';

export const REPORT_REASONS = ['wrong_answer', 'outdated', 'unclear', 'offensive'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Längster Kommentar zu einer Meldung; die Datenbank prüft dieselbe Grenze. */
export const MAX_REPORT_COMMENT = 500;

export interface Report {
  reporterId: string;
  reporterIsGuest: boolean;
  reporterGamesPlayed: number;
  reason: ReportReason;
}

/** Gewicht einer einzelnen Meldung. Gäste mit zu wenig Partien zählen nicht. */
export function reportWeight(
  report: Pick<Report, 'reporterIsGuest' | 'reporterGamesPlayed'>,
  config: ReportConfig = DEFAULT_REPORT_CONFIG,
): number {
  if (!report.reporterIsGuest) return config.registeredWeight;
  return report.reporterGamesPlayed >= config.guestMinGames ? config.guestWeight : 0;
}

/** Summe der Gewichte, jeder Melder zählt höchstens einmal (das höchste Gewicht). */
export function totalReportWeight(
  reports: readonly Report[],
  config: ReportConfig = DEFAULT_REPORT_CONFIG,
): number {
  const perReporter = new Map<string, number>();
  for (const report of reports) {
    const weight = reportWeight(report, config);
    perReporter.set(report.reporterId, Math.max(perReporter.get(report.reporterId) ?? 0, weight));
  }
  let total = 0;
  for (const weight of perReporter.values()) total += weight;
  return total;
}

/**
 * Soll die Frage vorläufig gesperrt werden?
 * `protectedUntil` ist das Ende der Schutzfrist nach einer Freigabe.
 * Es zählen nur Meldungen, die nach der letzten Freigabe eingegangen sind;
 * die Filterung übernimmt der Aufrufer.
 */
export function shouldLockQuestion(
  reports: readonly Report[],
  protectedUntil: number | null,
  now: number,
  config: ReportConfig = DEFAULT_REPORT_CONFIG,
): boolean {
  if (protectedUntil !== null && now < protectedUntil) return false;
  return totalReportWeight(reports, config) >= config.lockThreshold;
}

/** Ende der Schutzfrist, wenn ein Reviewer eine gesperrte Frage freigibt. */
export function protectionEnd(
  releasedAt: number,
  config: ReportConfig = DEFAULT_REPORT_CONFIG,
): number {
  return releasedAt + config.protectionDays * 86_400_000;
}
