import { expect, test, type Page } from '@playwright/test';

/**
 * Jede Seite lädt ohne JavaScript-Fehler und bleibt nicht im Ladezustand hängen,
 * einmal als Gast und einmal als Admin.
 */

const PAGES = ['/', '/invite', '/club/new', '/leaderboard', '/stats', '/avatar', '/contribute', '/login', '/review', '/admin', '/impressum', '/datenschutz', '/delete-account'];
const LOADING = /^(Lade …|Loading …)$/;

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    // 4xx der API sind erwartbar (Gast vor dem Anlegen, fehlende Rechte); 5xx prüft der Handler unten.
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(`console: ${m.text()}`);
  });
  page.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`);
  });
  return errors;
}

async function expectPageHealthy(page: Page, path: string) {
  const errors = collectErrors(page);
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await expect(page.getByText(LOADING)).toHaveCount(0);
  expect(errors, `Fehler auf ${path}`).toEqual([]);
}

test.describe('als Gast', () => {
  test('sucht beim ersten Besuch erst auf Knopfdruck einen Gegner', async ({ page }) => {
    const searches: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/api/matchmaking')) searches.push(r.url());
    });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('button', { name: /Erstes Spiel starten|Start your first game/ })).toBeVisible();
    expect(searches).toEqual([]);
  });

  for (const path of PAGES) {
    test(`lädt ${path}`, async ({ page }) => {
      await expectPageHealthy(page, path);
    });
  }
});

test.describe('als Admin', () => {
  const token = process.env.E2E_ADMIN_TOKEN;
  test.skip(!token, 'E2E_ADMIN_TOKEN fehlt (npm run e2e setzt es)');

  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: 'oq_session', value: token!, url: baseURL! }]);
  });

  for (const path of PAGES) {
    test(`lädt ${path}`, async ({ page }) => {
      await expectPageHealthy(page, path);
    });
  }

  test('zeigt Fragen in der Administration', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.locator('.card').filter({ hasText: /DE|EN/ }).first()).toBeVisible();
  });
});
