import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// apps/web/tsconfig.json erweitert die von SvelteKit erzeugte .svelte-kit/tsconfig.json. Fehlt sie (frischer
// Checkout oder Worktree), bricht das Übersetzen der Web-Tests ab. Darum erzeugt sie `npm test` selbst.
const web = fileURLToPath(new URL('apps/web/', import.meta.url));
if (!existsSync(`${web}.svelte-kit/tsconfig.json`)) {
  execFileSync('npx', ['svelte-kit', 'sync'], { cwd: web, stdio: 'inherit' });
}

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts', '.claude/hooks/test/**/*.test.ts'],
    // Gegen echtes PostgreSQL (PG_TEST_URL) teilen sich alle Testdateien eine Datenbank und leeren sie
    // vor jedem Test; parallel würden sie sich gegenseitig die Daten löschen.
    fileParallelism: !process.env.PG_TEST_URL,
  },
});
