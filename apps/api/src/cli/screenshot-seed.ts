/**
 * Nur für die lokale Entwicklung: legt erfundene Spieler, Clubs und Partien an, aus denen
 * `scripts/play-screenshots.sh` die Store-Screenshots aufnimmt.
 *   npm run screenshot-seed -w @openquiz/api -- <API-Adresse> [de|en] [zoom]
 * Gibt JSON mit Sitzungs-Token, Partie-IDs und der richtigen Antwort der offenen Frage aus. Mit `zoom` kommt für
 * das Werbevideo (`scripts/play-video.sh`) eine Partie mit offener Zoomfrage dazu.
 * Frühere Läufe räumt das Skript vorher ab (Konten `screenshots-*@openquiz.test` samt Partien).
 */
import { createPgDb, createSession } from '@openquiz/server';

const api = process.argv[2]?.replace(/\/$/, '');
/** Sprache der Partien und Fragen (folgt dem Kopf Accept-Language des Besitzers der Einladung). */
const language = process.argv[3] === 'en' ? 'en' : 'de';
const withZoom = process.argv[4] === 'zoom';
const url = process.env.DATABASE_URL;
if (!api || !url) {
  console.error('Aufruf: screenshot-seed <API-Adresse>   (DATABASE_URL aus der .env)');
  process.exit(1);
}
const host = new URL(url).hostname;
if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
  console.error(`screenshot-seed läuft nur gegen eine lokale Datenbank (DATABASE_URL zeigt auf ${host}).`);
  process.exit(1);
}

const db = createPgDb(url);

const PLAYERS = {
  lena: { nickname: 'Lena', avatar: 'fuchs-3-4', xp: 9000 },
  jonas: { nickname: 'Jonas', avatar: 'baer-6-1', xp: 0 },
  mia: { nickname: 'Mia', avatar: 'katze-1-5', xp: 0 },
  tom: { nickname: 'Tom', avatar: 'frosch-4-0', xp: 0 },
  clara: { nickname: 'Clara', avatar: 'eule-7-3', xp: 100 },
  felix: { nickname: 'Felix', avatar: 'panda-2-2', xp: 0 },
} as const;
type Name = keyof typeof PLAYERS;

const tokens = {} as Record<Name, string>;
const accountIds = {} as Record<Name, string>;

async function call<T>(token: string, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(api + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Accept-Language': language },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text}`);
  return JSON.parse(text) as T;
}

interface Turn {
  slot: 0 | 1;
  action: 'choose_category' | 'answer';
  roundIndex: number;
}
interface Detail {
  status: string;
  view: { mySlot: 0 | 1; turn: Turn | null; rounds: { categoryChoices: string[] }[] } | null;
}
interface Question {
  text: string;
  answers: string[];
}

/** Der Antwort-Index, der in der Anzeige der Spielerin richtig ist (aus der Datenbank). */
async function rightIndex(q: Question): Promise<number> {
  const { rows } = await db.query<{ answers: string[]; correct_index: number }>(
    `SELECT v.answers, v.correct_index FROM question_versions v
       JOIN questions qu ON qu.id = v.question_id AND qu.current_version = v.version
      WHERE v.text = $1 LIMIT 1`,
    [q.text],
  );
  const row = rows[0];
  if (!row) throw new Error(`Frage nicht gefunden: ${q.text}`);
  return q.answers.indexOf(row.answers[row.correct_index]!);
}

/** Trefferquote als Zähler: Von je `of` Fragen sind `hit` richtig. */
type Skill = { hit: number; of: number };

/**
 * Spielt Züge der Partie, solange `stop` nicht zutrifft. `moves` zählt gespielte Züge
 * (Kategorie wählen oder eine Frage beantworten); `stop` prüft vor jedem Zug.
 */
async function play(
  gameId: string,
  players: [Name, Name],
  skills: Record<string, Skill>,
  stop: (d: Detail, who: Name, moves: number) => boolean,
): Promise<void> {
  const counters: Record<string, number> = {};
  for (let moves = 0; moves < 60; moves++) {
    const d = await call<Detail>(tokens[players[0]], 'GET', `/api/games/${gameId}`);
    const turn = d.view?.turn;
    if (!d.view || !turn || d.status !== 'active') return;
    const who = turn.slot === d.view.mySlot ? players[0] : players[1];
    if (stop(d, who, moves)) return;
    const token = tokens[who];
    if (turn.action === 'choose_category') {
      // Die kürzeste Kategorie: lange Namen brechen im Fragekopf auf dem schmalen Bildschirm um.
      const choice = [...d.view.rounds[turn.roundIndex]!.categoryChoices].sort((x, y) => x.length - y.length)[0]!;
      await call(token, 'POST', `/api/games/${gameId}/category`, { categoryId: choice });
    } else {
      const q = await call<Question>(token, 'GET', `/api/games/${gameId}/question`);
      const skill = skills[who] ?? { hit: 2, of: 3 };
      const n = (counters[who] = (counters[who] ?? 0) + 1);
      const wantRight = (n * 7) % skill.of < skill.hit;
      const right = await rightIndex(q);
      await call(token, 'POST', `/api/games/${gameId}/answer`, { choice: wantRight ? right : (right + 1) % 4 });
    }
  }
  throw new Error(`Partie ${gameId} kommt nicht zum Ziel`);
}

const never = () => false;

/** Text der richtigen Antwort auf die nächste offene Frage des Spielers (für den Screenshot der Auflösung). */
async function nextRightText(gameId: string, who: Name): Promise<string> {
  const { rows } = await db.query<{ player0_id: string; state: { rounds: { categoryId: string | null; questions: { id: string }[]; answers: unknown[][] }[] } }>(
    'SELECT player0_id, state FROM games WHERE id = $1',
    [gameId],
  );
  const game = rows[0]!;
  const slot = game.player0_id === accountIds[who] ? 0 : 1;
  const round = game.state.rounds.filter((r) => r.categoryId).at(-1)!;
  const questionId = round.questions[round.answers[slot]!.length]!.id;
  const { rows: q } = await db.query<{ answers: string[]; correct_index: number }>(
    `SELECT v.answers, v.correct_index FROM question_versions v
       JOIN questions qu ON qu.id = v.question_id AND qu.current_version = v.version
      WHERE qu.id = $1`,
    [questionId],
  );
  return q[0]!.answers[q[0]!.correct_index]!;
}

async function newGame(creator: Name, joiner: Name): Promise<string> {
  const { inviteCode } = await call<{ inviteCode: string }>(tokens[creator], 'POST', '/api/invite-link');
  const { gameId } = await call<{ gameId: string }>(tokens[joiner], 'POST', `/api/invites/${inviteCode}/join`);
  return gameId;
}

/** Das Chamäleon aus data/questions/*-zoom.json: Zuerst ist nur der eingerollte Schwanz zu sehen. */
const ZOOM_IMAGE = 'e14a5f494016cf848caedd9b31927e66.webp';

/**
 * Lena ist bei einer Zoomfrage am Zug, die Mia schon richtig, aber langsam beantwortet hat: So steht der Punkt fest,
 * sobald Lena antwortet. Kategorie und Frage setzt die Datenbank, statt dass der Zufall sie wählt.
 */
async function zoomGame(): Promise<{ gameId: string; answer: string }> {
  const types = '?questionTypes=text,zoom';
  const { rows } = await db.query<{ id: string; version: number; answers: string[]; correct_index: number }>(
    `SELECT qu.id, v.version, v.answers, v.correct_index FROM question_versions v
       JOIN questions qu ON qu.id = v.question_id AND qu.current_version = v.version
      WHERE v.image = $1 AND qu.language = $2 AND qu.category_id = 'zoom' LIMIT 1`,
    [ZOOM_IMAGE, language],
  );
  const q = rows[0];
  if (!q) throw new Error(`Die Zoomfragen fehlen: data/questions/${language}-zoom.json importieren.`);
  const answer = q.answers[q.correct_index]!;

  const gameId = await newGame('lena', 'mia');
  await db.query(
    `UPDATE games SET state = jsonb_set(state, '{rounds,0,categoryChoices,0}', '"zoom"') WHERE id = $1`,
    [gameId],
  );
  await call(tokens.mia, 'POST', `/api/games/${gameId}/category${types}`, { categoryId: 'zoom' });
  const first = { id: q.id, version: q.version, categoryId: 'zoom', correctIndex: q.correct_index, duel: 'zoom' };
  await db.query(`UPDATE games SET state = jsonb_set(state, '{rounds,0,questions,0}', $2::jsonb) WHERE id = $1`, [
    gameId,
    JSON.stringify(first),
  ]);
  for (let i = 0; i < 3; i++) {
    const shown = await call<Question>(tokens.mia, 'GET', `/api/games/${gameId}/question${types}`);
    // Langsamer, als Lena im Video antwortet.
    if (i === 0) await new Promise((done) => setTimeout(done, 8500));
    const choice = i === 0 ? shown.answers.indexOf(answer) : 0;
    await call(tokens.mia, 'POST', `/api/games/${gameId}/answer${types}`, { choice });
  }
  return { gameId, answer };
}

/** Eine komplett gespielte Partie. */
async function finished(a: Name, b: Name, skillA: Skill, skillB: Skill): Promise<string> {
  const id = await newGame(a, b);
  await play(id, [a, b], { [a]: skillA, [b]: skillB }, never);
  return id;
}

try {
  const old = `(SELECT id FROM accounts WHERE email LIKE 'screenshots-%@openquiz.test')`;
  // Die Clubs zuerst: Mit dem Konto verschwindet nur die Mitgliedschaft, der Gründer blockiert sonst das Löschen.
  await db.query(`DELETE FROM clubs WHERE founder_id IN ${old}`);
  await db.query(`DELETE FROM games WHERE player0_id IN ${old} OR player1_id IN ${old}`);
  await db.query(`DELETE FROM accounts WHERE id IN ${old}`);

  for (const [name, p] of Object.entries(PLAYERS) as [Name, (typeof PLAYERS)[Name]][]) {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO accounts (nickname, email, xp) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET nickname = EXCLUDED.nickname, xp = EXCLUDED.xp RETURNING id`,
      // Die Erfahrung vor dem Avatar: Partyhut und Krone gibt es erst ab einem Level.
      [p.nickname, `screenshots-${name}@openquiz.test`, p.xp],
    );
    accountIds[name] = rows[0]!.id;
    tokens[name] = await createSession(db, rows[0]!.id, new Date(), 1, 'screenshot-seed');
    await call(tokens[name], 'PATCH', '/api/me', { avatar: p.avatar });
  }

  // Serie für die Startseite; die Partien unten zählen noch zur Erfahrung dazu.
  await db.query(
    `UPDATE accounts SET streak_days = 11, longest_streak = 23, streak_shields = 1,
            last_played_on = current_date - 1
      WHERE id = $1`,
    [accountIds.lena],
  );

  // Clubs vor den Partien, damit diese schon Ligapunkte bringen.
  const club = async (name: string, members: Name[]) => {
    const { clubId } = await call<{ clubId: string }>(tokens.lena, 'POST', '/api/clubs', { name, language });
    const { inviteCode } = await call<{ inviteCode: string }>(tokens.lena, 'GET', `/api/clubs/${clubId}`);
    for (const m of members) await call(tokens[m], 'POST', `/api/club-invites/${inviteCode}/join`);
    return { clubId, inviteCode };
  };
  const clubs = {
    family: await club(language === 'de' ? 'Familie' : 'Family', ['jonas', 'mia', 'tom', 'clara']),
    work: await club(language === 'de' ? 'Büro' : 'Office', ['jonas', 'felix']),
  };

  const strong: Skill = { hit: 5, of: 6 };
  const good: Skill = { hit: 4, of: 6 };
  const mid: Skill = { hit: 3, of: 6 };
  const weak: Skill = { hit: 2, of: 6 };

  // Beendete Partien, die die Ranglisten füllen. Lena gewinnt gegen Mia (neues Ergebnis) und Jonas (schon gesehen).
  const win = await finished('mia', 'lena', mid, strong);
  const seenWin = await finished('lena', 'jonas', strong, good);
  await call(tokens.lena, 'POST', `/api/games/${seenWin}/seen`);
  await finished('clara', 'lena', weak, strong);
  await finished('jonas', 'mia', good, mid);
  await finished('tom', 'clara', mid, good);
  await finished('felix', 'tom', weak, mid);
  await finished('jonas', 'felix', strong, weak);
  await finished('mia', 'clara', good, mid);

  // Laufende Partien auf der Startseite von Lena.
  const turn = await newGame('tom', 'lena');
  await play(turn, ['lena', 'tom'], { tom: good }, (d, who, moves) => moves >= 14 && who === 'lena' && d.view?.turn?.action === 'answer');
  const choose = await newGame('clara', 'lena');
  await play(choose, ['lena', 'clara'], { clara: mid, lena: good }, (d, who, moves) => moves >= 7 && who === 'lena' && d.view?.turn?.action === 'choose_category');
  const waiting = await newGame('lena', 'felix');
  await play(waiting, ['lena', 'felix'], { lena: strong }, (_d, who, moves) => moves >= 4 && who === 'felix');
  await call(tokens.lena, 'POST', '/api/games');
  const rightAnswer = await nextRightText(turn, 'lena');
  const zoom = withZoom ? await zoomGame() : null;
  // Die Medaille vom Levelaufstieg soll nicht über den Bildern liegen.
  await call(tokens.lena, 'POST', '/api/me/level-seen', { level: 1000 });

  console.log(JSON.stringify({ tokens, accountIds, clubs, games: { win, turn, choose, waiting, zoom: zoom?.gameId }, rightAnswer, zoomAnswer: zoom?.answer }));
} finally {
  await db.close();
}
