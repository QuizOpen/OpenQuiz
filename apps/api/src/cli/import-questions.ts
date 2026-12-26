/**
 * Importiert Fragen aus einer JSON-Datei (Format siehe data/questions/de-seed.json).
 *   DATABASE_URL=... npm run import-questions -w @openquiz/api -- ../../data/questions/de-seed.json
 * Die Fragen sind sofort im Spiel: Nur geprüfte Dateien importieren.
 */
import { readFileSync } from 'node:fs';
import { createPgDb, importQuestions, migrate, type ImportFile } from '@openquiz/server';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const path = args.find((a) => !a.startsWith('--'));
const url = process.env.DATABASE_URL;
if (!path || !url) {
  console.error('Aufruf: DATABASE_URL=... import-questions <datei.json>');
  process.exit(1);
}

const db = createPgDb(url);
try {
  await migrate(db, process.env.MIGRATIONS_DIR ?? fileURLToPath(new URL('../../../../packages/db/migrations', import.meta.url)));
  const file = JSON.parse(readFileSync(path, 'utf8')) as ImportFile;
  const r = await importQuestions(db, file);
  console.log(`Importiert: ${r.imported}, bereits vorhanden: ${r.duplicates}, ungültig: ${r.invalid.length}`);
  for (const bad of r.invalid) console.log(`  #${bad.index}: ${bad.reason}`);
  if (r.invalid.length) process.exitCode = 1;
} finally {
  await db.close();
}
