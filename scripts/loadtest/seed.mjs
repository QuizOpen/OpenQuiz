// Testdaten: Spieler mit Sitzung, Partie-Historie, gesehene Fragen, XP und laufende Partien.
import { DB_URL, USERS, call, pg, playTurn, sha256, tokenOf } from './lib.mjs';

const ACTIVE_PER_USER = Number(process.env.ACTIVE ?? 3); // Partien, zu denen jeder Spieler einlädt
const HISTORY_PER_USER = Number(process.env.HISTORY ?? 15);
const SEEN_PER_USER = Number(process.env.SEEN ?? 200);
const TEMPLATE_GAMES = 40;

const db = new pg.Pool({ connectionString: DB_URL, max: 8 });
const q = (sql, params) => db.query(sql, params);
const started = Date.now();
const log = (m) => console.log(`[${Math.round((Date.now() - started) / 1000)}s] ${m}`);

async function parallel(n, concurrency, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < n) await fn(next++);
  }));
}

/** Spieler `a` lädt ein, `b` nimmt an und beginnt. */
async function startGame(a, b) {
  const { inviteCode } = await call(a, 'POST', '/api/games');
  return (await call(b, 'POST', `/api/invites/${inviteCode}/join`)).gameId;
}

// 1. Konten und Sitzungen
await q(
  `INSERT INTO accounts (nickname, email, elo, games_played, xp, created_at, last_seen_at)
   SELECT 'Last' || i, 'last' || i || '@lt.test', 800 + (random() * 600)::int, 20 + (random() * 200)::int,
          (random() * 5000)::int, now() - interval '60 days' + i * interval '1 second', now()
     FROM generate_series(0, $1::int - 1) AS i`,
  [USERS],
);
const { rows: accounts } = await q("SELECT id, substring(nickname from 5)::int AS i FROM accounts WHERE email LIKE '%@lt.test'");
await q(
  `INSERT INTO sessions (account_id, token_hash, expires_at)
   SELECT *, now() + interval '1 year' FROM unnest($1::uuid[], $2::text[])`,
  [accounts.map((a) => a.id), accounts.map((a) => sha256(tokenOf(a.i)))],
);
log(`${USERS} Konten mit Sitzung`);

// 2. Vorlagen für beendete Partien: echte Partien über die API durchspielen
await parallel(TEMPLATE_GAMES, 10, async (k) => {
  const a = USERS - 1 - 2 * k;
  const b = a - 1;
  const gameId = await startGame(a, b);
  for (let turn = 0; turn < 40; turn++) {
    if ((await playTurn(b, gameId)).status !== 'active') break;
    if ((await playTurn(a, gameId)).status !== 'active') break;
  }
});
log(`${TEMPLATE_GAMES} Vorlagen-Partien durchgespielt`);

// 3. Historie: beendete Partien aus den Vorlagen klonen
await q(
  `WITH t AS (SELECT array_agg(state) AS states FROM games WHERE status = 'finished'),
        u AS (SELECT array_agg(id ORDER BY nickname) AS ids FROM accounts WHERE email LIKE '%@lt.test'),
        p AS (SELECT g, 1 + (g % $1::int) AS a, 1 + ((g::bigint * 7919 + 13) % $1::int)::int AS b
                FROM generate_series(0, $1::int * $2::int - 1) AS g)
   INSERT INTO games (mode, status, player0_id, player1_id, state, winner, language, last_activity_at, created_at, finished_at)
   SELECT 'friend', 'finished', u.ids[p.a], u.ids[p.b], t.states[1 + (p.g % array_length(t.states, 1))],
          t.states[1 + (p.g % array_length(t.states, 1))] ->> 'winner', 'de',
          now() - (p.g % 30) * interval '1 day', now() - (p.g % 30) * interval '1 day', now() - (p.g % 30) * interval '1 day'
     FROM p, t, u WHERE p.a <> p.b`,
  [USERS, HISTORY_PER_USER],
);
log('Historie angelegt');

// 4. Gesehene Fragen und Wochen-XP
await q(
  `INSERT INTO seen_questions (account_id, question_id, seen_at)
   SELECT a.id, qs.ids[1 + ((a.n * 7 + s * 131) % array_length(qs.ids, 1))], now()
     FROM (SELECT id, row_number() OVER (ORDER BY id) AS n FROM accounts WHERE email LIKE '%@lt.test') a,
          (SELECT array_agg(id ORDER BY id) AS ids FROM questions WHERE language = 'de' AND status = 'approved') qs,
          generate_series(0, $1::int - 1) AS s
   ON CONFLICT DO NOTHING`,
  [SEEN_PER_USER],
);
await q(
  `INSERT INTO xp_events (account_id, amount, reason, created_at)
   SELECT id, 10 + (random() * 40)::int, 'game', now() - random() * interval '2 days'
     FROM accounts, generate_series(1, 3) WHERE email LIKE '%@lt.test'`,
);
log('gesehene Fragen und XP angelegt');

// 5. Laufende Partien über die API
let done = 0;
await parallel(USERS * ACTIVE_PER_USER, 48, async (k) => {
  const a = k % USERS;
  const b = (a + 1 + Math.floor(k / USERS) * 97) % USERS;
  try {
    await startGame(a, b);
  } catch (e) {
    if (e.code !== 'limit_reached') throw e;
  }
  if (++done % 5000 === 0) log(`${done} laufende Partien`);
});

const { rows: sum } = await q(
  `SELECT (SELECT count(*) FROM accounts) AS accounts, (SELECT count(*) FROM games WHERE status = 'active') AS active,
          (SELECT count(*) FROM games WHERE status = 'finished') AS finished, (SELECT count(*) FROM seen_questions) AS seen,
          pg_size_pretty(pg_database_size(current_database())) AS size`,
);
console.log(sum[0]);
await db.end();
