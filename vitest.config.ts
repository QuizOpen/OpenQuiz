import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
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
  },
});
