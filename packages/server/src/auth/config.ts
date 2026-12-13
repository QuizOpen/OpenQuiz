import type { Db } from '../db/types';
import type { Mailer } from './mailer';

export interface AuthConfig {
  /** Öffentliche Basis-URL der Instanz, für den Link in der E-Mail. */
  baseUrl: string;
  /** Geheimnis für die Code-Hashes. Mindestens 16 Zeichen. */
  secret: string;
  loginTokenTtlMin: number;
  maxCodeAttempts: number;
  sessionTtlDays: number;
  guestSessionTtlDays: number;
  emailLimitPerHour: number;
  ipLimitPerHour: number;
  guestsPerIpPerDay: number;
  guestInactiveDays: number;
}

export function authConfig(
  partial: Pick<AuthConfig, 'baseUrl' | 'secret'> & Partial<AuthConfig>,
): AuthConfig {
  if (partial.secret.length < 16) throw new Error('AUTH-Secret muss mindestens 16 Zeichen haben');
  return {
    loginTokenTtlMin: 15,
    maxCodeAttempts: 5,
    sessionTtlDays: 90,
    guestSessionTtlDays: 365,
    emailLimitPerHour: 5,
    ipLimitPerHour: 20,
    guestsPerIpPerDay: 20,
    guestInactiveDays: 30,
    ...partial,
  };
}

export interface AuthDeps {
  db: Db;
  mailer: Mailer;
  config: AuthConfig;
  /** Uhr; in Tests austauschbar. */
  now?: () => Date;
  /** Zeitzone der Instanz; beim Zusammenführen zweier Konten entscheidet ihr Kalendertag, welche Serie noch lebt. */
  timeZone?: string;
  /** Zufallsquelle für Spitznamen; in Tests austauschbar. */
  rng?: () => number;
  /** Meldet Fehler beim Senden der Login-E-Mail, die nach der Antwort passieren. Standard: `console.error`. */
  onMailError?: (err: unknown, to: string) => void;
}

export const nowOf = (deps: Pick<AuthDeps, 'now'>): Date => (deps.now ?? (() => new Date()))();

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;
