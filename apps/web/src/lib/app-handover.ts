/**
 * Ist die Android-App auf diesem Gerät installiert, überlässt der Browser ihr die Benachrichtigungen; sonst käme
 * jede doppelt (Web-Push und App). Hier stehen die Erkennung und die Entscheidung, was zu tun ist; das An- und
 * Abmelden macht `notifications.svelte.ts`.
 */

export interface HandoverState {
  /** Der Browser hat die Benachrichtigungen früher von sich aus an die App abgegeben. */
  byApp: boolean;
  /** Der Spieler hat sie hier trotz installierter App wieder eingeschaltet. */
  keep: boolean;
  /** Der Spieler hat sie hier selbst ausgeschaltet. */
  off: boolean;
  permission: NotificationPermission;
}

/**
 * - `pause`: Web-Push abmelden (auch wiederholt, falls das Abmelden zuletzt scheiterte)
 * - `resume`: Die App ist weg, Web-Push wieder anmelden
 * - `clear`: Die App ist weg, aber hier gab es nichts abzulösen (nie erlaubt oder selbst ausgeschaltet)
 */
export type HandoverStep = 'none' | 'pause' | 'resume' | 'clear';

/** `installed` ist `null`, wenn sich nicht feststellen lässt, ob die App da ist: Dann bleibt alles, wie es ist. */
export function handoverStep(installed: boolean | null, s: HandoverState): HandoverStep {
  if (installed === null) return s.byApp ? 'pause' : 'none';
  if (installed) return s.keep ? 'none' : 'pause';
  if (!s.byApp) return 'none';
  return s.permission === 'granted' && !s.off ? 'resume' : 'clear';
}

type RelatedAppsNavigator = { getInstalledRelatedApps?: () => Promise<{ platform: string }[]> };

/**
 * Fragt Chrome auf Android, ob eine der Apps aus `related_applications` im Web-Manifest installiert ist. Chrome meldet
 * sie nur, wenn die App diese Domain in ihren `asset_statements` nennt. Andere Browser kennen die Abfrage nicht.
 */
export async function nativeAppInstalled(browserNavigator: object): Promise<boolean | null> {
  const nav = browserNavigator as RelatedAppsNavigator; // fehlt in den DOM-Typen
  if (typeof nav.getInstalledRelatedApps !== 'function') return null;
  try {
    return (await nav.getInstalledRelatedApps()).some((app) => app.platform === 'play');
  } catch {
    return null;
  }
}
