/**
 * Pfad in der App für einen geöffneten Link. Nur der Anmeldelink aus der E-Mail gilt; alles andere wird ignoriert,
 * auch wenn Android es schickt.
 */
export function appPathForLink(url: string): string | null {
  try {
    const link = new URL(url);
    const token = link.searchParams.get('token');
    if (link.pathname !== '/login/verify' || !token) return null;
    return `/login/verify?token=${encodeURIComponent(token)}`;
  } catch {
    return null;
  }
}
