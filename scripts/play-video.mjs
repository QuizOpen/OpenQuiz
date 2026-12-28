// Erzeugt das Werbevideo für den Play-Eintrag (1920×1080, 30 Bilder/s, WebM ohne Ton, zum Hochladen auf YouTube).
// Erst wird die echte App beim Spielen aufgenommen, dann jedes Videobild aus diesen Aufnahmen und den
// Einblendungen zusammengesetzt. Aufruf über `scripts/play-video.sh`; Partien und Spieler kommen als JSON
// über SEED (apps/api/src/cli/screenshot-seed.ts), die Sprache über SHOT_LANG (de oder en).
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import pg from 'pg';

const lang = process.env.SHOT_LANG === 'en' ? 'en' : 'de';
const seed = JSON.parse(process.env.SEED ?? '{}');
const web = process.env.WEB ?? 'http://localhost:5173';
const root = new URL('..', import.meta.url).pathname;
const out = join(root, 'store-video', `openquiz-${lang}.webm`);
const work = mkdtempSync(join(tmpdir(), 'openquiz-video-'));
const FPS = 30;
const PHONE = { width: 390, height: 780 };

const T = {
  de: {
    claim: 'Das Wissensduell', chips: ['Ohne Werbung', 'Ohne In-App-Käufe'],
    choose: ['Wähle deine Kategorie', 'Eine von drei. Du entscheidest.'],
    question: ['20 Sekunden pro Frage', 'Die Zeit läuft um die Frage ab.'],
    reveal: ['Sofort die Auflösung', 'Und du siehst, was dein Gegner getippt hat.'],
    zoom: ['Zoom: Wer erkennt’s zuerst?', 'Das Bild weitet sich. Die schnellere richtige Antwort punktet.'],
    win: ['Gewinne das Duell', 'Gegen Freunde oder Zufallsgegner.'],
    avatar: ['Dein eigener Avatar', 'Über 30 Tiere mit Farben und Zubehör.'],
    ranks: ['Serien, Clubs, Ranglisten', 'Jeden Tag ein Grund für eine Runde.'],
    outro: ['Keine Werbung.', 'Keine Käufe.', 'Einfach spielen.'], start: 'Zug starten',
  },
  en: {
    claim: 'The trivia duel', chips: ['No ads', 'No in-app purchases'],
    choose: ['Pick your category', 'One of three. Your call.'],
    question: ['20 seconds per question', 'Watch the time run out around it.'],
    reveal: ['Instant answers', 'And see what your opponent picked.'],
    zoom: ['Zoom: spot it first', 'The picture widens. The faster right answer wins.'],
    win: ['Win the duel', 'Against friends or random players.'],
    avatar: ['Your own avatar', 'Over 30 animals with colours and accessories.'],
    ranks: ['Streaks, clubs, leaderboards', 'A reason to play every day.'],
    outro: ['No ads.', 'No purchases.', 'Just play.'], start: 'Start turn',
  },
}[lang];

// --- 1. Aufnehmen ----------------------------------------------------------------
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
/** Index der richtigen Antwort zur angezeigten Frage, damit im Video richtig getippt wird. */
async function rightIndex(text, answers) {
  const { rows } = await db.query(
    `SELECT v.answers, v.correct_index FROM question_versions v
       JOIN questions q ON q.id = v.question_id AND q.current_version = v.version WHERE v.text = $1 LIMIT 1`,
    [text],
  );
  if (!rows[0]) throw new Error(`Frage nicht gefunden: ${text}`);
  return answers.indexOf(rows[0].answers[rows[0].correct_index]);
}

const browser = await chromium.launch({ args: ['--force-device-scale-factor=2'] });
const context = await browser.newContext({
  viewport: PHONE, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  locale: lang === 'en' ? 'en-US' : 'de-DE', colorScheme: 'light',
});
await context.grantPermissions(['notifications'], { origin: web });
await context.addCookies([{ name: 'oq_session', value: seed.tokens.lena, url: web }]);
await context.addInitScript(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = 'footer{display:none} ::-webkit-scrollbar{display:none}';
    document.head.append(style);
  });
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const file = join(work, `app-${String(frames.length).padStart(5, '0')}.jpg`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  frames.push({ t: metadata.timestamp, file });
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});

const scenes = {};
const taps = [];
const now = () => Date.now() / 1000;
const wait = (ms) => page.waitForTimeout(ms);
async function open(path) {
  await page.goto(web + path);
  await page.waitForLoadState('networkidle');
  await wait(700);
}
/** Nimmt `action` als Szene auf. */
async function record(name, action) {
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: PHONE.width * 2, maxHeight: PHONE.height * 2 });
  await wait(150);
  const start = now();
  await action();
  scenes[name] = { start, end: now() };
  await cdp.send('Page.stopScreencast');
}
async function tap(locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  taps.push({ t: now(), x: box.x + box.width / 2, y: box.y + box.height / 2 });
  await wait(260);
  await locator.click();
}
const scrollSmooth = (to, ms) =>
  page.evaluate(
    ([to, ms]) =>
      new Promise((done) => {
        const from = scrollY, t0 = performance.now();
        const step = (t) => {
          const p = Math.min(1, (t - t0) / ms);
          scrollTo(0, from + (to - from) * (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2));
          p < 1 ? requestAnimationFrame(step) : done();
        };
        requestAnimationFrame(step);
      }),
    [to, ms],
  );

async function answerCurrent() {
  const text = (await page.locator('.question h2').textContent()).trim();
  const answers = (await page.locator('button.answer .text').allTextContents()).map((s) => s.trim());
  await tap(page.locator('button.answer').nth(await rightIndex(text, answers)));
}

await open(`/game/${seed.games.choose}`);
await record('choose', async () => {
  await wait(1800);
  // Nicht „Reihenfolge“: Dort gibt es keine Antwort zum Antippen, die das Video zeigen könnte.
  await tap(page.locator('button.cat').filter({ hasNotText: /Reihenfolge|Ordering/ }).first());
  await wait(1900);
});
// Zwischen den Szenen: bis die erste Frage steht.
const start = page.getByRole('button', { name: T.start });
await page.locator('button.answer').first().or(start).first().waitFor({ timeout: 15_000 });
if (await start.isVisible()) await start.click();
await page.locator('button.answer').first().waitFor({ timeout: 15_000 });
await record('question', async () => {
  await wait(4200);
});
await record('reveal', async () => {
  await answerCurrent();
  await wait(3100);
});
await open(`/game/${seed.games.zoom}`);
await record('zoom', async () => {
  await wait(500);
  await tap(start);
  // Erst die Ankündigung der Kategorie, dann weitet sich der Ausschnitt.
  await page.locator('button.answer').first().waitFor({ timeout: 15_000 });
  await wait(4800);
  await tap(page.getByRole('button', { name: seed.zoomAnswer, exact: true }));
  await wait(3600);
});
await record('win', async () => {
  await page.goto(`${web}/game/${seed.games.win}`);
  await page.waitForLoadState('networkidle');
  await wait(3600);
});
// Der erste Teil der Szene (leere Seite beim Laden) gehört nicht ins Video.
scenes.win.start = frames.find((f) => f.t > scenes.win.start + 0.35)?.t ?? scenes.win.start;
await open('/avatar');
await record('avatar', async () => {
  const choices = page.locator('main button:has(svg)');
  for (const i of [3, 4, 22, 11]) {
    await tap(choices.nth(i));
    await wait(650);
  }
});
await open('/');
await record('ranks', async () => {
  await wait(1100);
  await scrollSmooth(380, 1900);
  await wait(1200);
});
await browser.close();
await db.end();

// --- 2. Zusammensetzen --------------------------------------------------------------
const b64 = (file, type) => `data:image/${type};base64,${readFileSync(join(root, file)).toString('base64')}`;
const icon = b64('fastlane/metadata/android/de-DE/images/icon.png', 'png');

// Zeitplan des Videos: Vorspann, Szenen in Originalgeschwindigkeit, Abspann.
const plan = [{ kind: 'intro', len: 3.5 }];
for (const name of ['choose', 'question', 'reveal', 'zoom', 'win', 'avatar', 'ranks']) {
  plan.push({ kind: 'app', name, len: scenes[name].end - scenes[name].start });
}
plan.push({ kind: 'outro', len: 4.5 });
let at = 0;
for (const p of plan) {
  p.at = at;
  at += p.len;
}
const total = at;

const rays = Array.from({ length: 24 }, (_, i) => {
  const p = (a) => `${(1400 + 1800 * Math.cos(a)).toFixed(0)} ${(540 + 1800 * Math.sin(a)).toFixed(0)}`;
  const a = (i / 24) * 2 * Math.PI;
  return `<path d="M1400 540L${p(a)}L${p(a + Math.PI / 24)}Z"/>`;
}).join('');
const stage = `<!doctype html><meta charset="utf-8"><style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { width:1920px; height:1080px; overflow:hidden; font-family:Lato, 'DejaVu Sans', sans-serif; color:#f1fbf9;
         background:linear-gradient(135deg,#0b1a1f,#10343a 55%,#1d6f73); }
  #rays { position:absolute; inset:0; opacity:.08; fill:#69c3ae; }
  .layer { position:absolute; inset:0; }
  .center { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:38px; text-align:center; }
  .icon { width:340px; height:340px; border-radius:76px; box-shadow:0 30px 70px #0008; }
  h1 { font-size:140px; font-weight:900; letter-spacing:-3px; line-height:1; }
  .claim { font-size:58px; font-weight:700; color:#8fd6c6; }
  .chips { display:flex; gap:28px; }
  .chip { background:#fbbf24; color:#10262b; font-size:44px; font-weight:900; border-radius:60px; padding:18px 44px; }
  .chip::before { content:'✓  '; }
  .outro { font-size:104px; font-weight:900; line-height:1.15; }
  .outro span { display:block; }
  .url { font-size:44px; color:#cfe3e2; }
  #text { position:absolute; left:130px; top:0; bottom:0; width:850px; display:flex; flex-direction:column; justify-content:center; gap:34px; }
  #text h2 { font-size:100px; font-weight:900; line-height:1.08; letter-spacing:-1px; }
  #text p { font-size:44px; line-height:1.35; color:#cfe3e2; }
  #brand { position:absolute; left:130px; top:70px; display:flex; align-items:center; gap:22px; font-size:44px; font-weight:900; }
  #brand img { width:84px; height:84px; border-radius:20px; }
  #free { position:absolute; left:130px; bottom:70px; display:flex; gap:18px; }
  #free .chip { font-size:30px; padding:12px 28px; }
  #phone { position:absolute; left:1130px; top:44px; width:604px; height:1164px; border-radius:72px; background:#05090b;
           padding:22px; box-shadow:0 40px 90px #000a, 0 0 0 3px #3b4a50; }
  #screen { position:relative; width:560px; height:1120px; border-radius:52px; overflow:hidden; background:#f5f6f9; }
  #confetti { position:absolute; inset:0; }
  #screen img { display:block; width:100%; height:100%; }
  #tap { position:absolute; width:110px; height:110px; margin:-55px; border-radius:50%; border:6px solid #fbbf24; background:#fbbf2455; }
</style>
<svg id="rays" viewBox="0 0 1920 1080">${rays}</svg>
<div id="intro" class="layer center"><img class="icon" src="${icon}"><h1>OpenQuiz</h1><div class="claim">${T.claim}</div>
  <div class="chips">${T.chips.map((c) => `<div class="chip">${c}</div>`).join('')}</div></div>
<div id="app" class="layer">
  <div id="brand"><img src="${icon}">OpenQuiz</div>
  <div id="text"><h2></h2><p></p></div>
  <div id="free">${T.chips.map((c) => `<div class="chip">${c}</div>`).join('')}</div>
  <div id="phone"><div id="screen"><img id="shot" src="${pathToFileURL(frames[0].file)}"><div id="tap"></div></div></div>
</div>
<div id="outro" class="layer center"><img class="icon" src="${icon}">
  <div class="outro">${T.outro.map((l) => `<span>${l}</span>`).join('')}</div><div class="url">OpenQuiz · www.openquiz.de</div></div>
<canvas id="confetti" width="1920" height="1080"></canvas>`;
writeFileSync(join(work, 'stage.html'), stage);

const data = {
  plan, scenes, taps, captions: T,
  frames: frames.map((f) => ({ t: f.t, url: pathToFileURL(f.file).href })),
  scale: 560 / PHONE.width,
};
const studio = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const canvas = await studio.newPage({ viewport: { width: 1920, height: 1080 } });
await canvas.goto(pathToFileURL(join(work, 'stage.html')).href);
await canvas.evaluate((data) => {
  const $ = (s) => document.querySelector(s);
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (v) => 1 - (1 - clamp(v)) ** 3;
  const rise = (el, p, d = 60) => {
    el.style.opacity = ease(p);
    el.style.transform = `translateY(${(1 - ease(p)) * d}px)`;
  };
  // Konfetti wie in der App, hier selbst gezeichnet: Die Aufnahme erfasst deren Zeichenfläche nicht.
  let n = 7;
  const rnd = () => (n = (n * 48271) % 2147483647) / 2147483647;
  const colors = ['#69c3ae', '#fbbf24', '#f472b6', '#34d399', '#f87171', '#38bdf8'];
  const pieces = Array.from({ length: 260 }, (_, i) => {
    const left = i % 2 === 0;
    const angle = ((left ? 62 : 118) + (rnd() - 0.5) * 44) * (Math.PI / 180);
    const speed = 1500 + rnd() * 1500;
    return {
      x: left ? -20 : 1940, vx: Math.cos(angle) * speed, vy: -Math.sin(angle) * speed,
      w: 14 + rnd() * 14, h: 18 + rnd() * 18, spin: (rnd() - 0.5) * 14, flip: 5 + rnd() * 8, color: colors[i % colors.length],
    };
  });
  const ctx = $('#confetti').getContext('2d');
  const confetti = (age) => {
    ctx.clearRect(0, 0, 1920, 1080);
    if (age < 0 || age > 3.4) return;
    const drag = 1.7;
    const travel = (1 - Math.exp(-drag * age)) / drag;
    for (const p of pieces) {
      ctx.save();
      ctx.globalAlpha = clamp((3.4 - age) / 0.6);
      ctx.translate(p.x + p.vx * travel, 1100 + p.vy * travel + 330 * age * age);
      ctx.rotate(p.spin * age);
      ctx.scale(1, Math.cos(p.flip * age));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
  };
  window.render = async (t) => {
    const s = data.plan.findLast((p) => p.at <= t);
    const local = t - s.at;
    confetti(s.name === 'win' ? local - 0.1 : -1);
    for (const id of ['intro', 'app', 'outro']) $(`#${id}`).style.display = id === s.kind ? '' : 'none';
    $('#rays').style.transform = `rotate(${t * 1.2}deg)`;
    $('#rays').style.transformOrigin = '1400px 540px';
    if (s.kind === 'intro') {
      const parts = [...$('#intro').children];
      parts.forEach((el, i) => rise(el, (local - i * 0.22) / 0.45));
    } else if (s.kind === 'outro') {
      rise($('#outro .icon'), local / 0.5);
      [...$('#outro .outro').children].forEach((el, i) => rise(el, (local - 0.3 - i * 0.55) / 0.4));
      rise($('#outro .url'), (local - 2) / 0.5);
    } else {
      const [head, sub] = data.captions[s.name];
      $('#text h2').textContent = head;
      $('#text p').textContent = sub;
      rise($('#text h2'), local / 0.4);
      rise($('#text p'), (local - 0.15) / 0.4);
      $('#phone').style.transform = s.name === 'choose' ? `translateY(${(1 - ease(local / 0.6)) * 700}px)` : '';
      const appTime = data.scenes[s.name].start + local;
      const frame = data.frames.findLast((f) => f.t <= appTime) ?? data.frames[0];
      const img = $('#shot');
      if (img.src !== frame.url) {
        img.src = frame.url;
        await img.decode();
      }
      const tap = data.taps.find((x) => appTime >= x.t && appTime < x.t + 0.55);
      const dot = $('#tap');
      dot.style.display = tap ? '' : 'none';
      if (tap) {
        const p = (appTime - tap.t) / 0.55;
        Object.assign(dot.style, {
          left: `${tap.x * data.scale}px`, top: `${tap.y * data.scale}px`,
          opacity: 1 - p * p, transform: `scale(${0.4 + ease(p) * 0.8})`,
        });
      }
    }
  };
}, data);
await canvas.evaluate(() => document.fonts.ready);

const cache = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(homedir(), '.cache/ms-playwright');
const ffmpeg = readdirSync(cache)
  .filter((d) => d.startsWith('ffmpeg-'))
  .map((d) => join(cache, d, 'ffmpeg-linux'))
  .find(existsSync);
if (!ffmpeg) throw new Error('ffmpeg fehlt: npx playwright install ffmpeg');
mkdirSync(join(root, 'store-video'), { recursive: true });
const encoder = spawn(
  ffmpeg,
  ['-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', 'pipe:0', '-y', '-an',
    '-c:v', 'libvpx-vp9', '-b:v', '8M', '-crf', '24', '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1', '-pix_fmt', 'yuv420p', out],
  { stdio: ['pipe', 'inherit', 'inherit'] },
);
const count = Math.round(total * FPS);
for (let i = 0; i < count; i++) {
  await canvas.evaluate((t) => window.render(t), i / FPS);
  const jpg = await canvas.screenshot({ type: 'jpeg', quality: 95 });
  // Standbilder zur Sichtkontrolle, alle zwei Sekunden.
  if (i % (FPS * 2) === FPS) writeFileSync(join(root, 'store-video', `${lang}-${String(Math.round(i / FPS)).padStart(2, '0')}s.jpg`), jpg);
  if (!encoder.stdin.write(jpg)) await once(encoder.stdin, 'drain');
}
encoder.stdin.end();
const [code] = await once(encoder, 'close');
await studio.close();
rmSync(work, { recursive: true, force: true });
if (code !== 0) throw new Error(`ffmpeg endete mit ${code}`);
console.log(`${out} (${total.toFixed(1)} s, ${frames.length} App-Bilder)`);
