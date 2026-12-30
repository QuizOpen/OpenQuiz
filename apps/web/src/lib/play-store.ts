/** Verweise auf die Android-App bei Google Play: wo sie erscheinen und wem der Hinweis gilt. */
import { isBot } from './bot';

export const PLAY_URL = 'https://play.google.com/store/apps/details?id=de.openquiz.app.play';

const withoutWww = (hostname: string) => hostname.replace(/^www\./, '');

/**
 * Die App aus Google Play verbindet sich ohne weitere Einstellung mit `appServer`. Eine eigene Instanz würde mit dem
 * Verweis ihre Spieler auf einen anderen Server schicken, deshalb bleibt er dort weg.
 */
export function offersPlayApp(hostname: string, appServer: string): boolean {
  return withoutWww(hostname) === withoutWww(new URL(appServer).hostname);
}

/** Ein Mensch auf einem Android-Gerät; Googles Suchmaschine gibt sich auch als Android aus. */
export const isAndroidPlayer = (userAgent: string): boolean => /android/i.test(userAgent) && !isBot(userAgent);
