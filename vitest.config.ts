import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// apps/web/tsconfig.json erweitert $app/tsconfig, das SvelteKit nach apps/web/node_modules/$app/tsconfig.json
// schreibt. Fehlt es (frischer Checkout oder Worktree), bricht das Übersetzen der Web-Tests ab. Darum erzeugt
// es `npm test` selbst.
const web = fileURLToPath(new URL('apps/web/', import.meta.url));
if (!existsSync(`${web}node_modules/$app/tsconfig.json`)) {
  execFileSync('npx', ['svelte-kit', 'sync'], { cwd: web, stdio: 'inherit' });
}

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts', '.claude/hooks/test/**/*.test.ts', 'scripts/test/**/*.test.ts'],
    // Gegen echtes PostgreSQL (PG_TEST_URL) teilen sich alle Testdateien eine Datenbank und leeren sie
    // vor jedem Test; parallel würden sie sich gegenseitig die Daten löschen.
    fileParallelism: !process.env.PG_TEST_URL,
    // Jede Testdatei mit Datenbank startet eine eigene PGlite-Instanz, die in der Spitze rund 1 GB braucht.
    // Ohne Obergrenze nimmt Vitest fast alle Kerne (auf 32 Kernen rund 15 GB) und wird dabei nicht schneller.
    // Für einen Lauf anders begrenzen: VITEST_MAX_WORKERS.
    maxWorkers: Math.max(1, Math.min(8, availableParallelism() - 1)),
    // Der erste beforeEach einer Datei legt die Datenbank an und spielt alle Migrationen ein. Das dauert
    // schon ohne Last 6 bis 7 s und läuft auf einem beschäftigten Rechner über die Vorgabe von 10 s.
    hookTimeout: 30_000,
  },
});
