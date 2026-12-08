/**
 * Konfetti-Kanonen aus beiden unteren Ecken, gezeichnet auf einer Leinwand über der ganzen Seite.
 * Die Leinwand fängt keine Klicks ab und verschwindet nach dem letzten Teilchen.
 * Bei „Bewegung reduzieren“ bleibt es aus.
 */

const COLORS = ['#4338ca', '#818cf8', '#fbbf24', '#f472b6', '#34d399', '#f87171', '#38bdf8'];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  flip: number;
  flipSpeed: number;
  w: number;
  h: number;
  color: string;
  round: boolean;
}

export function fireConfetti(opts: { perSide?: number; durationMs?: number } = {}): void {
  if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const perSide = opts.perSide ?? 90;
  const durationMs = opts.durationMs ?? 3800;

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '1000' });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);

  // Geschwindigkeit an die Bildschirmhöhe anpassen, damit die Kanonen etwa bis zur Mitte reichen.
  const power = Math.sqrt(height) * 0.75;
  const pieces: Piece[] = [];
  for (const side of [0, 1] as const) {
    for (let i = 0; i < perSide; i++) {
      const angle = ((side === 0 ? 58 : 122) + (Math.random() - 0.5) * 40) * (Math.PI / 180);
      const speed = power * (0.55 + Math.random() * 0.6);
      pieces.push({
        x: side === 0 ? -10 : width + 10,
        y: height + 10,
        vx: Math.cos(angle) * speed,
        vy: -Math.sin(angle) * speed,
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.3,
        flip: Math.random() * Math.PI,
        flipSpeed: 0.08 + Math.random() * 0.12,
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
        round: Math.random() < 0.25,
      });
    }
  }

  const start = performance.now();
  let last = start;
  const frame = (t: number) => {
    // In Bildern zu 60 Hz rechnen, damit schnelle und langsame Bildschirme gleich aussehen.
    const step = Math.min((t - last) / 16.7, 3);
    last = t;
    const fade = Math.max(0, Math.min(1, (durationMs - (t - start)) / 600));
    ctx.clearRect(0, 0, width, height);
    for (const p of pieces) {
      p.vx *= Math.pow(0.985, step);
      p.vy = p.vy * Math.pow(0.985, step) + 0.32 * step;
      p.x += p.vx * step + Math.sin(p.flip) * 0.6;
      p.y += p.vy * step;
      p.angle += p.spin * step;
      p.flip += p.flipSpeed * step;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.scale(1, Math.cos(p.flip));
      ctx.fillStyle = p.color;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    }
    if (fade > 0 && pieces.some((p) => p.y < height + 20)) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
