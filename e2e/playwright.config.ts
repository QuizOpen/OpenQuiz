import { defineConfig } from '@playwright/test';

/**
 * Smoke-Tests gegen die laufende lokale Umgebung (npm run dev:api, npm run dev:web).
 * Start über `npm run e2e`, das Skript besorgt das Admin-Token und den Browser (Docker).
 */
export default defineConfig({
  testDir: '.',
  outputDir: './results',
  timeout: 30_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    screenshot: 'only-on-failure',
  },
});
