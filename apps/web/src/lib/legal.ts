/**
 * Feste Angaben für Impressum und Datenschutzerklärung. Name, Anschrift und E-Mail des Betreibers stehen
 * nicht hier, sondern in der .env des Servers (OPERATOR_*, siehe .env.example) und kommen über die API
 * (`GET /api/operator`, Zustand in operator.svelte.ts).
 */

/** Zuständige Aufsichtsbehörde für die Beschwerde nach Art. 77 DSGVO (Betreiber der öffentlichen Instanz sitzt in NRW). */
export const SUPERVISORY_AUTHORITY = {
  name: 'Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen',
  street: 'Kavalleriestraße 2–4',
  city: '40213 Düsseldorf',
  web: 'https://www.ldi.nrw.de',
} as const;

/** Stand der Datenschutzerklärung; bei jeder inhaltlichen Änderung anpassen. */
export const PRIVACY_UPDATED = { de: 'Dezember 2026', en: 'December 2026' } as const;
