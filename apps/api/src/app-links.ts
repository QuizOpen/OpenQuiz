/** Anwendungs-IDs der Android-App: F-Droid-Variante und Play-Variante (siehe docs/android.md). */
export const ANDROID_PACKAGES = ['de.openquiz.app', 'de.openquiz.app.play'];

const FINGERPRINT_RE = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

/**
 * Liest ANDROID_CERT_SHA256: SHA-256-Fingerabdrücke der Signaturzertifikate, durch Komma getrennt.
 * Fingerabdrücke sind öffentlich, im Gegensatz zum Schlüssel selbst. Ein falsch geschriebener Wert würde sonst
 * erst auffallen, wenn Android den Link nicht verifiziert, deshalb bricht der Start mit einer klaren Meldung ab.
 */
export function certFingerprintsFromEnv(env: Record<string, string | undefined>): string[] {
  const entries = (env.ANDROID_CERT_SHA256 ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  for (const entry of entries) {
    if (!FINGERPRINT_RE.test(entry)) {
      throw new Error(`ANDROID_CERT_SHA256: „${entry}“ ist kein SHA-256-Fingerabdruck (32 Bytes in Hex, durch Doppelpunkte getrennt)`);
    }
  }
  return entries;
}

/**
 * Inhalt von `/.well-known/assetlinks.json`: Damit öffnet Android Links der Instanz (Anmeldelink aus der E-Mail)
 * in der App statt im Browser. Ohne Fingerabdrücke bleibt die Liste leer, Android verifiziert dann nichts.
 */
export function assetLinks(fingerprints: string[]) {
  return ANDROID_PACKAGES.filter(() => fingerprints.length > 0).map((packageName) => ({
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: packageName, sha256_cert_fingerprints: fingerprints },
  }));
}
