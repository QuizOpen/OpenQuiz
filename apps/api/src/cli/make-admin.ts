/**
 * Macht ein bestehendes, registriertes Konto zum Admin.
 *   DATABASE_URL=... npm run make-admin -w @openquiz/api -- name@example.org
 */
import { createPgDb } from '@openquiz/server';

const email = process.argv[2]?.trim().toLowerCase();
const url = process.env.DATABASE_URL;
if (!email || !url) {
  console.error('Aufruf: DATABASE_URL=... make-admin <E-Mail-Adresse>');
  process.exit(1);
}

const db = createPgDb(url);
try {
  const res = await db.query('UPDATE accounts SET is_admin = true WHERE email = $1 AND deleted_at IS NULL', [email]);
  if (res.rowCount === 0) {
    console.error(`Kein Konto mit der Adresse ${email} gefunden. Bitte erst einmal per E-Mail anmelden.`);
    process.exitCode = 1;
  } else {
    console.log(`${email} ist jetzt Admin.`);
  }
} finally {
  await db.close();
}
