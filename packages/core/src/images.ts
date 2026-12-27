/**
 * Bilder von Bildfragen (docs/fragetypen.md): wie die Dateien heißen, welche Lizenzen sie haben dürfen und was davon
 * die Oberfläche zeigen muss.
 */
import { GAME_CONFIG } from './config';

/** Dateiname eines Bilds: die ersten 32 Zeichen der SHA-256-Summe seines Inhalts. Er verrät nichts über das Motiv. */
export const IMAGE_FILE_PATTERN = /^[0-9a-f]{32}\.webp$/;

/** Größte erlaubte Bilddatei: Die Zeit zur Frage läuft, während das Bild lädt, und jede bleibt für immer im Git. */
export const MAX_IMAGE_BYTES = 300_000;

export const MIN_IMAGE_ALT = 5;
export const MAX_IMAGE_ALT = 300;

/** `PD` = gemeinfrei. Nichts mit Verbot kommerzieller Nutzung oder Bearbeitung; bei CC auch Länderfassungen. */
const LICENSE = /^(?:PD|CC0 1\.0|ODbL 1\.0|CC (BY(?:-SA)?) ([1-4]\.[05])(?: ([a-z]{2}))?)$/;

export function isImageLicense(license: string): boolean {
  return LICENSE.test(license);
}

/** Adresse des Lizenztexts; gemeinfreie Bilder haben keinen. */
export function imageLicenseUrl(license: string): string | null {
  if (license === 'CC0 1.0') return 'https://creativecommons.org/publicdomain/zero/1.0/';
  if (license === 'ODbL 1.0') return 'https://opendatacommons.org/licenses/odbl/1-0/';
  const [, kind, version, port] = LICENSE.exec(license) ?? [];
  if (!kind) return null;
  return `https://creativecommons.org/licenses/${kind.toLowerCase()}/${version}/${port ? `${port}/` : ''}`;
}

/**
 * Fixpunkt der Vergrößerung je Achse (`transform-origin`), damit der erste Ausschnitt einer Zoomfrage um `focus`
 * liegt. Am Rand rückt er so weit nach innen, dass der Ausschnitt ganz im Bild bleibt.
 */
export function zoomOrigin(focus: number): number {
  const share = 1 / GAME_CONFIG.zoomStartScale;
  return Math.min(1, Math.max(0, (focus - share / 2) / (1 - share)));
}

/**
 * Verlangt die Lizenz, dass Urheber und Lizenz schon am Bild stehen, solange die Frage läuft? Bei gemeinfreien
 * Bildern nicht, und das ist wichtig: Bei einem Gemälde ist der Urheber oft die Lösung.
 */
export function imageNeedsCredit(license: string): boolean {
  return license !== 'PD' && license !== 'CC0 1.0';
}

/**
 * Muss der Nachweis auch den Werktitel nennen? CC-Lizenzen vor 4.0 verlangen ihn, ab 4.0 nicht mehr. Bei allem,
 * was hier nicht ausdrücklich ausgenommen ist, bleibt er stehen.
 */
export function imageNeedsTitle(license: string): boolean {
  return imageNeedsCredit(license) && !/^CC BY(-SA)? 4\.0$/.test(license);
}
