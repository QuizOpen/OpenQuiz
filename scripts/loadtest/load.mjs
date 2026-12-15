// Lasttest: gleichzeitig online Spieler mit dem Verhalten der Weboberfläche.
//   node load.mjs 1000,2000 ergebnis.json      (über run.sh starten)
import { exec, execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { DB_URL, USERS, call, pg, playTurn, report, sleep, stats } from './lib.mjs';

const STAGE_S = Number(process.env.STAGE_S ?? 60);
const WARMUP_S = Number(process.env.WARMUP_S ?? 30);
const rand = (a, b) => a + Math.random() * (b - a);
const run = promisify(exec);
const apiPid = execSync(`ss -ltnpH 'sport = :${process.env.API_PORT}'`).toString().match(/pid=(\d+)/)[1];
const db = new pg.Pool({ connectionString: DB_URL, max: 1 });

// Verzögert sich die Ereignisschleife des Lastgenerators, sind die Latenzen nicht die des Servers.
let maxLag = 0;
{
  let last = performance.now();
  setInterval(() => {
    const now = performance.now();
    maxLag = Math.max(maxLag, now - last - 100);
    last = now;
  }, 100).unref();
}

/** CPU von API-Prozess und Datenbank (100 % = ein Kern). Asynchron, damit die Last weiterläuft. */
async function cpu() {
  const [api, postgres] = await Promise.all([
    run(`top -b -n 2 -d 2 -p ${apiPid}`).then(({ stdout }) => Number(stdout.trim().split('\n').at(-1).trim().split(/\s+/)[8])),
    run(`docker stats --no-stream --format '{{.CPUPerc}}' ${process.env.CONTAINER}`).then(({ stdout }) => parseFloat(stdout)),
  ]);
  return { api: Math.round(api), postgres: Math.round(postgres) };
}

const gamePage = 'GET /api/games/:id';
const listGames = async (i) => (await call(i, 'GET', '/api/games')).games;
const board = (i, kind) => call(i, 'GET', `/api/leaderboards/${kind}`);

/** Ein Spieler, der die App offen hat: Startseite, eigene Züge, Warten auf den Gegner. */
async function player(i, stopAt) {
  await sleep(rand(0, WARMUP_S * 750)); // verteilt einsteigen
  while (Date.now() < stopAt) {
    try {
      // App öffnen
      await call(i, 'GET', '/api/me');
      let games = await listGames(i);
      await Promise.all([call(i, 'GET', '/api/matchmaking'), call(i, 'GET', '/api/clubs'), board(i, 'weekly'), board(i, 'elo')]);
      const sessionEnd = Math.min(Date.now() + rand(120, 300) * 1000, stopAt);
      while (Date.now() < sessionEnd) {
        const mine = games.filter((g) => g.status === 'active' && g.myTurn);
        if (mine.length && Math.random() < 0.7) {
          const g = mine[Math.floor(Math.random() * mine.length)];
          await playTurn(i, g.id, () => rand(2000, 8000));
          // Auf der Spielseite auf den Gegner warten (wie die Oberfläche: 4 s, ×1,5 bis 30 s)
          const leave = Math.min(Date.now() + rand(20, 60) * 1000, stopAt);
          let delay = 4000;
          let last = '';
          while (Date.now() < leave) {
            await sleep(delay);
            const d = await call(i, 'GET', `/api/games/${g.id}`, null, gamePage);
            const key = `${d.status}:${d.lastActivityAt}`;
            delay = key === last ? Math.min(delay * 1.5, 30_000) : 4000;
            last = key;
            if (d.status !== 'active' || d.view?.turn?.slot === d.view?.mySlot) break;
          }
        } else {
          await sleep(15_000); // die Startseite fragt alle 15 s ab
        }
        games = await listGames(i);
      }
    } catch (e) {
      // Fehler zählt die Statistik; kurz warten und wie ein Nutzer neu laden.
      if (!e.status) await sleep(1000);
    }
  }
}

/** Womit die Datenbank in der Messzeit beschäftigt war. */
async function topStatements() {
  const { rows } = await db.query(
    `SELECT round(100 * total_exec_time / sum(total_exec_time) OVER ())::int AS "%", calls::int,
            round(mean_exec_time::numeric, 2)::float8 AS "ms", round(total_exec_time)::int AS "total ms",
            left(regexp_replace(query, '\\s+', ' ', 'g'), 100) AS query
       FROM pg_stat_statements s JOIN pg_database d ON d.oid = s.dbid
      WHERE d.datname = current_database()
      ORDER BY total_exec_time DESC LIMIT 12`,
  );
  return rows;
}

const [levels = '1000,2000', out] = process.argv.slice(2);
const results = [];
let offset = 0;
for (const n of levels.split(',').map(Number)) {
  const stopAt = Date.now() + (WARMUP_S + STAGE_S) * 1000;
  const running = Array.from({ length: n }, (_, k) => player((offset + k) % USERS, stopAt));
  offset += n;
  await sleep(WARMUP_S * 1000);
  stats.clear();
  maxLag = 0;
  await db.query('SELECT pg_stat_statements_reset()');
  const samples = [];
  const sampler = setInterval(() => cpu().then((c) => samples.push(c)), 10_000);
  await sleep(STAGE_S * 1000);
  clearInterval(sampler);
  const result = { users: n, ...report(STAGE_S), cpu: samples, lagMs: Math.round(maxLag), statements: await topStatements() };
  results.push(result);
  const avg = (key) => Math.round(samples.reduce((sum, c) => sum + c[key], 0) / (samples.length || 1));
  const t = result.total;
  console.log(
    `\n=== ${n} Spieler: ${t['req/s']} req/s, p50 ${t.p50} ms, p95 ${t.p95} ms, p99 ${t.p99} ms, ${t.errors} Fehler, ` +
      `CPU API ${avg('api')} % / Postgres ${avg('postgres')} %, Client-Lag max ${result.lagMs} ms`,
  );
  console.table(result.rows);
  console.table(result.statements);
  if (out) writeFileSync(out, JSON.stringify(results, null, 1));
  await Promise.all(running);
}
await db.end();
process.exit(0);
