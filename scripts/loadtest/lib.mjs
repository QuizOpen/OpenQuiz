// Gemeinsame Helfer für Testdaten und Lasttest.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

export const pg = createRequire(import.meta.url)('pg');
export const BASE = process.env.BASE;
export const DB_URL = process.env.DB_URL;
export const USERS = Number(process.env.USERS ?? 10_000);
/** Sitzungstoken des Testspielers `i`; `seed.mjs` legt die Sitzungen dazu an. */
export const tokenOf = (i) => `loadtest-token-${i}`;
export const sha256 = (v) => createHash('sha256').update(v).digest('hex');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Latenzen und Fehler pro Endpunkt (Name ohne IDs). */
export const stats = new Map();

function record(name, ms, ok) {
  let s = stats.get(name);
  if (!s) stats.set(name, (s = { lat: [], errors: 0 }));
  s.lat.push(ms);
  if (!ok) s.errors++;
}

export async function call(i, method, path, body, name = `${method} ${path}`) {
  const t0 = performance.now();
  let ok = false;
  try {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        authorization: `Bearer ${tokenOf(i)}`,
        'accept-language': 'de',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    ok = res.ok;
    if (!res.ok) {
      const err = new Error(`${res.status} ${name}: ${data?.error?.code ?? text.slice(0, 100)}`);
      err.status = res.status;
      err.code = data?.error?.code;
      throw err;
    }
    return data;
  } finally {
    record(name, performance.now() - t0, ok);
  }
}

const GAME = 'GET /api/games/:id';

/**
 * Spielt den Zug von Spieler `i`, solange er dran ist: Kategorie wählen, Fragen starten und beantworten.
 * `think` liefert die Bedenkzeit vor jeder Antwort in Millisekunden.
 */
export async function playTurn(i, gameId, think = () => 0) {
  let detail = await call(i, 'GET', `/api/games/${gameId}`, null, GAME);
  for (let step = 0; step < 10; step++) {
    const view = detail.view;
    if (!view?.turn || detail.status !== 'active' || view.turn.slot !== view.mySlot) return detail;
    if (view.turn.action === 'choose_category') {
      const [categoryId] = view.rounds[view.turn.roundIndex].categoryChoices;
      detail = await call(i, 'POST', `/api/games/${gameId}/category`, { categoryId }, 'POST /api/games/:id/category');
      continue;
    }
    await call(i, 'GET', `/api/games/${gameId}/question`, null, 'GET /api/games/:id/question');
    await sleep(think());
    const res = await call(i, 'POST', `/api/games/${gameId}/answer`, { choice: Math.floor(Math.random() * 4) }, 'POST /api/games/:id/answer');
    detail = res.game;
  }
  return detail;
}

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;
const round = (v) => +v.toFixed(1);

function row(endpoint, latencies, errors, seconds) {
  const lat = [...latencies].sort((a, b) => a - b);
  return {
    endpoint,
    n: lat.length,
    'req/s': round(lat.length / seconds),
    p50: round(percentile(lat, 50)),
    p95: round(percentile(lat, 95)),
    p99: round(percentile(lat, 99)),
    errors,
  };
}

export function report(seconds) {
  const entries = [...stats.entries()].sort((a, b) => b[1].lat.length - a[1].lat.length);
  const all = entries.flatMap(([, s]) => s.lat);
  const errors = entries.reduce((sum, [, s]) => sum + s.errors, 0);
  return { total: row('alle', all, errors, seconds), rows: entries.map(([name, s]) => row(name, s.lat, s.errors, seconds)) };
}
