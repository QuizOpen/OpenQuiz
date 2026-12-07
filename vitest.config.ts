import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
    // Gegen echtes PostgreSQL (PG_TEST_URL) teilen sich alle Testdateien eine Datenbank und leeren sie
    // vor jedem Test; parallel würden sie sich gegenseitig die Daten löschen.
    fileParallelism: !process.env.PG_TEST_URL,
  },
});
