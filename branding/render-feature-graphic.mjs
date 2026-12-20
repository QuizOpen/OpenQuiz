// Rendert branding/feature-graphic.svg (deutsch) und feature-graphic-en.svg als JPEG (1024×500, ohne Alphakanal)
// für Google Play und F-Droid; die deutsche ist auch das Bild der Linkvorschau der Website.
// Aufruf aus dem Repo-Wurzelverzeichnis (Playwright mit Chromium aus node_modules):
//   node branding/render-feature-graphic.mjs
import { copyFileSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 500 } });
for (const [lang, source] of [['de-DE', 'feature-graphic.svg'], ['en-US', 'feature-graphic-en.svg']]) {
  const out = `fastlane/metadata/android/${lang}/images/featureGraphic.jpg`;
  await page.setContent(`<style>html,body{margin:0}svg{display:block}</style>${readFileSync(`${root}branding/${source}`, 'utf8')}`);
  await page.screenshot({ path: root + out, type: 'jpeg', quality: 95, clip: { x: 0, y: 0, width: 1024, height: 500 } });
  console.log(`${out} erzeugt.`);
}
await browser.close();
copyFileSync(`${root}fastlane/metadata/android/de-DE/images/featureGraphic.jpg`, `${root}apps/web/static/og-image.jpg`);
