// Erzeugt PNG-Icons (Web und Android) aus den SVGs in diesem Ordner.
// Aufruf aus dem Repo-Wurzelverzeichnis (Playwright mit Chromium nötig), z. B.:
//   docker run --rm -v "$PWD:/work" -w /work --user "$(id -u):$(id -g)" -e HOME=/tmp \
//     mcr.microsoft.com/playwright:v1.49.1-noble sh -c 'cd /tmp && npm i -s playwright@1.49.1 && NODE_PATH=/tmp/node_modules node /work/branding/render-icons.mjs'
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.NODE_PATH ? `${process.env.NODE_PATH}/playwright` : 'playwright');

const root = new URL('..', import.meta.url).pathname;
const b = await chromium.launch();
const page = await b.newPage();
async function render(svgFile, size, outFile, { round = false } = {}) {
  const svg = readFileSync(root + svgFile, 'utf8');
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px;${round ? 'border-radius:50%;' : ''}}</style>${svg}`,
  );
  await page.screenshot({ path: root + outFile, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
const res = 'apps/android/android/app/src/main/res';
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, f] of Object.entries(dens)) {
  await render('branding/maskable.svg', 48 * f, `${res}/mipmap-${d}/ic_launcher.png`);
  await render('branding/maskable.svg', 48 * f, `${res}/mipmap-${d}/ic_launcher_round.png`, { round: true });
  await render('branding/foreground.svg', 108 * f, `${res}/mipmap-${d}/ic_launcher_foreground.png`);
}
await render('branding/logo.svg', 192, 'apps/web/static/icon-192.png');
await render('branding/maskable.svg', 512, 'apps/web/static/icon-512-maskable.png');
await render('branding/logo.svg', 512, 'branding/logo-512.png');
await b.close();
console.log('Icons erzeugt.');
