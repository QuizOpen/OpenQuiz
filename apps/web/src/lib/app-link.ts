/** Link einer Benachrichtigung der App (`NotificationHelper`) auf eine Partie. */
const GAME_LINK = /^openquiz:\/\/game\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i;

/** Link einer Benachrichtigung über eine Clubeinladung; die Einladung steht auf der Startseite. */
const INVITATIONS_LINK = 'openquiz://invitations';

/** Pfad eines Einladungs- oder Clublinks (`inviteUrl`, `clubInviteUrl`); der Code ist base64url. */
const INVITE_PATH = /^(\/club)?\/join\/[A-Za-z0-9_-]+$/;

/**
 * Pfad in der App für einen geöffneten Link. Nur der Anmeldelink aus der E-Mail, ein Einladungs- oder Clublink und der Link
 * einer eigenen Benachrichtigung gelten; alles andere wird ignoriert, auch wenn Android es schickt.
 */
export function appPathForLink(url: string): string | null {
  // Per Muster statt `URL`: Ältere WebViews zerlegen eigene Schemata anders.
  const game = GAME_LINK.exec(url);
  if (game) return `/game/${game[1]}`;
  if (url === INVITATIONS_LINK) return '/';
  try {
    const link = new URL(url);
    if (INVITE_PATH.test(link.pathname)) return link.pathname;
    const token = link.searchParams.get('token');
    if (link.pathname !== '/login/verify' || !token) return null;
    return `/login/verify?token=${encodeURIComponent(token)}`;
  } catch {
    return null;
  }
}
