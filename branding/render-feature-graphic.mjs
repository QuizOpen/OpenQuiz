// Rendert branding/feature-graphic.svg als JPEG (1024×500, ohne Alphakanal) für Google Play und F-Droid
// und als Bild der Linkvorschau der Website.
// Aufruf aus dem Repo-Wurzelverzeichnis (Playwright mit Chromium aus node_modules):
//   node branding/render-feature-graphic.mjs
import { copyFileSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url).pathname;
const out = 'fastlane/metadata/android/de-DE/images/featureGraphic.jpg';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 500 } });
await page.setContent(`<style>html,body{margin:0}svg{display:block}</style>${readFileSync(`${root}branding/feature-graphic.svg`, 'utf8')}`);
await page.screenshot({ path: root + out, type: 'jpeg', quality: 100, clip: { x: 0, y: 0, width: 1024, height: 500 } });
await browser.close();
copyFileSync(root + out, `${root}apps/web/static/og-image.jpg`);
console.log(`${out} erzeugt.`);
