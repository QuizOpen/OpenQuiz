// Nimmt Screenshots für Google Play und F-Droid auf, immer im Verhältnis 9:16 (Handy: 1080×1920).
// Läuft in `scripts/play-screenshots.sh` im Playwright-Image gegen die lokale Umgebung; die Partien und
// Spieler legt `apps/api/src/cli/screenshot-seed.ts` an (JSON über SEED, Web-Adresse über WEB).
// Die Sprache kommt aus LOCALE (de-DE oder en-US). Die Fenstergröße kommt aus VIEW_W, VIEW_H (CSS-Pixel) und SCALE; das Bild misst VIEW × SCALE.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const seed = JSON.parse(process.env.SEED ?? '{}');
const web = process.env.WEB ?? 'http://localhost:5173';
const outDir = process.env.OUT ?? 'fastlane/metadata/android/de-DE/images/phoneScreenshots';
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
// Standard: 360×640 CSS-Pixel bei Faktor 3 ergibt 1080×1920 Bildpunkte, wie ein Handy mit 360 dp Breite.
const context = await browser.newContext({
  viewport: { width: Number(process.env.VIEW_W ?? 360), height: Number(process.env.VIEW_H ?? 640) },
  deviceScaleFactor: Number(process.env.SCALE ?? 3),
  isMobile: true,
  hasTouch: true,
  locale: process.env.LOCALE ?? 'de-DE',
  colorScheme: 'light',
});
// Ohne die Erlaubnis läge die Benachrichtigungs-Erinnerung auf der Startseite.
await context.grantPermissions(['notifications'], { origin: web });
await context.addCookies([{ name: 'oq_session', value: seed.tokens.lena, url: web }]);
const page = await context.newPage();
// Die Fußzeile mit Entwicklungsversion (…dirty) gehört nicht in den Store.
await page.addInitScript(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = 'footer{display:none}';
    document.head.append(style);
  });
});

async function ready() {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(600);
}
let n = 0;
async function shot(name) {
  n += 1;
  await page.screenshot({ path: `${outDir}/${n}.png` });
  console.log(`${n}.png  ${name}`);
}

// 1. Startseite mit laufenden und beendeten Partien
await page.goto(web);
await ready();
await shot('start');

// 2. Kategorie wählen
await page.goto(`${web}/game/${seed.games.choose}`);
await ready();
await shot('kategorie');

// 3. Frage, 4. Auflösung
await page.goto(`${web}/game/${seed.games.turn}`);
await ready();
await page.getByRole('button', { name: /Zug starten|Start turn/ }).click();
// Erst die Ankündigung der Kategorie, dann die Frage: warten, bis die Antworten da sind.
const right = page.getByRole('button', { name: seed.rightAnswer, exact: true });
await right.waitFor({ timeout: 10_000 });
await page.waitForTimeout(500);
await shot('frage');
await right.click();
await page.waitForTimeout(900);
await shot('antwort');

// 5. Sieg
await page.goto(`${web}/game/${seed.games.win}`);
await ready();
await page.waitForTimeout(1500);
await shot('sieg');

// 6. Wochenrangliste
await page.goto(`${web}/leaderboard`);
await ready();
await shot('rangliste');

await browser.close();
