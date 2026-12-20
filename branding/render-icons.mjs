// Erzeugt PNG-Icons (Web und Android) aus den SVGs in diesem Ordner.
// Aufruf aus dem Repo-Wurzelverzeichnis (Playwright mit Chromium nötig), z. B.:
//   docker run --rm -v "$PWD:/work" -w /work --user "$(id -u):$(id -g)" -e HOME=/tmp \
//     mcr.microsoft.com/playwright:v1.49.1-noble@sha256:70e367e0cbf60340a5b5fd562f6247a34eb3196efab9f88a3dd56482d9fe09d2 sh -c 'cd /tmp && npm i -s playwright@1.49.1 && NODE_PATH=/tmp/node_modules node /work/branding/render-icons.mjs'
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.NODE_PATH ? `${process.env.NODE_PATH}/playwright` : 'playwright');

const root = new URL('..', import.meta.url).pathname;
const b = await chromium.launch();
const page = await b.newPage();
async function render(svgFile, size, outFile, options) {
  await renderSvg(readFileSync(root + svgFile, 'utf8'), size, outFile, options);
}
async function renderSvg(svg, size, outFile, { round = false, square = false } = {}) {
  if (square) svg = svg.replace(/ rx="\d+"/, ''); // Ecken nicht vorab runden
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px;${round ? 'border-radius:50%;' : ''}}</style>${svg}`,
  );
  await page.screenshot({ path: root + outFile, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
const res = 'apps/android/android/app/src/main/res';
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const mark = readFileSync(root + 'branding/mark.svgfrag', 'utf8');
// Symbol der Benachrichtigungen: Android wertet nur die Deckkraft aus, deshalb das Motiv weiß und ohne Kachel.
// 24 dp groß, das Motiv füllt davon 22 dp.
const statIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="60.5 80.5 375 375">${mark.replace('url(#mark-grad)', '#fff')}</svg>`;
for (const [d, f] of Object.entries(dens)) {
  await render('branding/maskable.svg', 48 * f, `${res}/mipmap-${d}/ic_launcher.png`);
  await render('branding/maskable.svg', 48 * f, `${res}/mipmap-${d}/ic_launcher_round.png`, { round: true });
  await render('branding/foreground.svg', 108 * f, `${res}/mipmap-${d}/ic_launcher_foreground.png`);
  await renderSvg(statIcon, 24 * f, `${res}/drawable-${d}/ic_stat_openquiz.png`);
}
await render('branding/logo.svg', 192, 'apps/web/static/icon-192.png');
await render('branding/maskable.svg', 512, 'apps/web/static/icon-512-maskable.png');
await render('branding/logo.svg', 512, 'branding/logo-512.png');
// Play-Symbol: volles Quadrat ohne abgerundete Ecken, die Rundung setzt Google Play selbst.
await render('branding/logo.svg', 512, 'fastlane/metadata/android/de-DE/images/icon.png', { square: true });
// Startbildschirme (Capacitor): dunkle Fläche der App-Icons mit dem Motiv in der Mitte, Größen wie vorhanden.
for (const dir of readdirSync(root + res).filter((d) => d.startsWith('drawable'))) {
  const file = `${res}/${dir}/splash.png`;
  let png;
  try { png = readFileSync(root + file); } catch { continue; }
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  const size = Math.round(Math.min(w, h) * 0.4);
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>html,body{margin:0;height:100%;background:#0b1012;display:grid;place-items:center}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">${mark}</svg>`);
  await page.screenshot({ path: root + file, clip: { x: 0, y: 0, width: w, height: h } });
}
await b.close();
console.log('Icons erzeugt.');
