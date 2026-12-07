/**
 * Nur für die lokale Entwicklung: gibt ein Sitzungs-Token für ein Konto aus,
 * ohne Anmeldung per E-Mail. Legt das Konto an, wenn es fehlt.
 *   npm run dev-session -w @openquiz/api -- name@example.org [--admin]
 * Das Token taugt als Cookie `oq_session` (Browser, Playwright) oder als
 * `Authorization: Bearer <token>` (curl).
 */
import { createPgDb, createSession } from '@openquiz/server';

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith('--'))?.trim().toLowerCase();
const admin = args.includes('--admin');
const url = process.env.DATABASE_URL;

if (!email || !url) {
  console.error('Aufruf: dev-session <E-Mail-Adresse> [--admin]   (DATABASE_URL aus der .env)');
  process.exit(1);
}
const host = new URL(url).hostname;
if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
  console.error(`dev-session läuft nur gegen eine lokale Datenbank (DATABASE_URL zeigt auf ${host}).`);
  process.exit(1);
}

const db = createPgDb(url);
try {
  const nickname = email.split('@')[0]!.replace(/[^A-Za-z0-9]/g, '').slice(0, 20).padEnd(3, '0');
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO accounts (nickname, email, is_admin) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET is_admin = accounts.is_admin OR EXCLUDED.is_admin
     RETURNING id`,
    [nickname, email, admin],
  );
  const token = await createSession(db, rows[0]!.id, new Date(), 1, 'dev-session');
  console.log(token);
} finally {
  await db.close();
}
