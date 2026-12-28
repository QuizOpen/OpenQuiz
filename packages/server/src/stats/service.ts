import { DEFAULT_BALANCING_CONFIG, type BalancingConfig } from '@openquiz/core';
import type { Queryable } from '../db/types';
import { nowOf, requirePermission } from '../questions/roles';
import { IMAGE_COLUMNS, IMAGE_JOIN, mapImage } from '../questions/images';
import {
  DEFAULT_STATS_CONFIG,
  type QuestionStats,
  type QuestionStatsFilter,
  type QuestionStatsRow,
  type StatsConfig,
  type StatsDeps,
  type StatsOverview,
  type StatsSort,
} from './types';

const DAY = 86_400_000;

/** Schwellen aus der Tabelle `settings` (Schlüssel `stats`), sonst die Standardwerte. */
export async function loadStatsConfig(db: Queryable): Promise<StatsConfig> {
  const { rows } = await db.query<{ value: Partial<StatsConfig> }>("SELECT value FROM settings WHERE key = 'stats'");
  const v = rows[0]?.value ?? {};
  return { ...DEFAULT_STATS_CONFIG, ...v, target: { ...DEFAULT_STATS_CONFIG.target, ...v.target } };
}

/**
 * Grenzen der Bänder (Tabelle `settings`, Schlüssel `balancing`) und die Mindestmenge an Antworten,
 * ab der eine Frage überhaupt eingeordnet wird (dieselbe wie für die Bewertung in der Statistik).
 */
export async function loadBalancing(db: Queryable): Promise<{ config: BalancingConfig; minAnswers: number }> {
  const { rows } = await db.query<{ value: Partial<BalancingConfig> }>("SELECT value FROM settings WHERE key = 'balancing'");
  const stats = await loadStatsConfig(db);
  return { config: { ...DEFAULT_BALANCING_CONFIG, ...rows[0]?.value }, minAnswers: stats.minAnswers };
}

/** Antworten, für die „richtig“ etwas heißt (SQL über `answer_log l`): Schätzfragen haben keine Trefferquote. */
const WITH_RATE = `l.duel IS DISTINCT FROM 'estimate'`;

const rate = (correct: number, answers: number): number | null => (answers > 0 ? correct / answers : null);

/**
 * Statistik der aktuellen Fassung jeder Frage, auf die `where` (Bedingung über `questions q`) zutrifft.
 * `minParam` ist der Platzhalter der Mindestmenge an Antworten. Ergebnis ist die Tabelle `stats_rows`.
 *
 * Trennschärfe: Die Antwortenden mit bekanntem Elo werden nach Elo in zwei gleich große Hälften geteilt
 * (bei gleichem Elo entscheidet die Partie); verglichen wird die Trefferquote beider Hälften.
 */
function statsCte(where: string, minParam: string): string {
  return `
  WITH target AS (
    SELECT q.id AS question_id, q.current_version AS version, q.category_id, q.language, q.status,
           v.text, v.answers, v.correct_index, v.answer_values, ${IMAGE_COLUMNS}
      FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
      ${IMAGE_JOIN}
     WHERE ${where}
  ),
  cur AS (
    SELECT l.question_id, l.elo, l.correct, l.choice, l.elapsed_ms, l.game_id, l.slot
      FROM answer_log l JOIN target t ON t.question_id = l.question_id AND t.version = l.version
     WHERE ${WITH_RATE}
  ),
  agg AS (
    SELECT question_id,
           count(*)::int AS n,
           (count(*) FILTER (WHERE correct))::int AS c,
           (count(*) FILTER (WHERE choice IS NULL))::int AS timeouts,
           avg(elapsed_ms)::float8 AS avg_ms,
           ARRAY[(count(*) FILTER (WHERE choice = 0))::int, (count(*) FILTER (WHERE choice = 1))::int,
                 (count(*) FILTER (WHERE choice = 2))::int, (count(*) FILTER (WHERE choice = 3))::int] AS choices
      FROM cur GROUP BY question_id
  ),
  disc AS (
    SELECT question_id, count(*)::int AS ne,
           (avg(correct::int) FILTER (WHERE half = 2) - avg(correct::int) FILTER (WHERE half = 1))::float8 AS d
      FROM (SELECT question_id, correct, ntile(2) OVER (PARTITION BY question_id ORDER BY elo, game_id, slot) AS half
              FROM cur WHERE elo IS NOT NULL) h
     GROUP BY question_id
  ),
  total AS (
    SELECT l.question_id, count(*)::int AS n, (count(*) FILTER (WHERE l.correct))::int AS c
      FROM answer_log l JOIN target t ON t.question_id = l.question_id WHERE ${WITH_RATE} GROUP BY l.question_id
  ),
  stats_rows AS (
    SELECT t.*,
           COALESCE(agg.n, 0) AS n, COALESCE(agg.c, 0) AS c, COALESCE(agg.timeouts, 0) AS timeouts, agg.avg_ms,
           -- Bei Reihenfolge-Fragen ist choice die Nummer einer Folge, keine Antwort: Es gibt keine Verteilung.
           CASE WHEN t.answer_values IS NULL THEN COALESCE(agg.choices, ARRAY[0, 0, 0, 0]) ELSE ARRAY[0, 0, 0, 0] END AS choices,
           CASE WHEN disc.ne >= ${minParam} THEN disc.d END AS d,
           COALESCE(total.n, 0) AS total_n, COALESCE(total.c, 0) AS total_c,
           COALESCE(agg.n, 0) >= ${minParam} AS enough,
           t.answer_values IS NULL AND COALESCE(agg.n, 0) >= ${minParam}
             AND (SELECT max(x) FROM unnest(agg.choices) WITH ORDINALITY u(x, i) WHERE i - 1 <> t.correct_index)
                 > agg.choices[t.correct_index + 1] AS suspicious
      FROM target t
      LEFT JOIN agg ON agg.question_id = t.question_id
      LEFT JOIN disc ON disc.question_id = t.question_id
      LEFT JOIN total ON total.question_id = t.question_id
  )`;
}

function mapStats(r: Record<string, any>): QuestionStats {
  return {
    current: {
      version: r.version,
      answers: r.n,
      correct: r.c,
      rate: rate(r.c, r.n),
      timeouts: r.timeouts,
      avgMs: r.avg_ms === null ? null : Math.round(r.avg_ms),
      choices: r.choices,
      discrimination: r.d,
      enough: r.enough,
      suspicious: r.suspicious === true,
    },
    allVersions: { answers: r.total_n, correct: r.total_c, rate: rate(r.total_c, r.total_n) },
  };
}

/** Statistik der aktuellen Fassung der genannten Fragen (für Review und Administration). */
export async function loadQuestionStats(db: Queryable, questionIds: readonly string[]): Promise<Map<string, QuestionStats>> {
  if (questionIds.length === 0) return new Map();
  const config = await loadStatsConfig(db);
  const { rows } = await db.query<Record<string, any>>(`${statsCte('q.id = ANY($1::uuid[])', '$2')} SELECT * FROM stats_rows`, [
    [...new Set(questionIds)],
    config.minAnswers,
  ]);
  return new Map(rows.map((r) => [r.question_id, mapStats(r)]));
}

const ORDER: Record<StatsSort, string> = {
  rate_asc: 'c::float8 / NULLIF(n, 0) ASC NULLS LAST',
  rate_desc: 'c::float8 / NULLIF(n, 0) DESC NULLS LAST',
  answers: 'n DESC',
  discrimination: 'd ASC NULLS LAST',
  timeouts: 'timeouts::float8 / NULLIF(n, 0) DESC NULLS LAST',
};

/** Fragen mit ihrer Statistik, filter- und sortierbar (nur Admins). */
export async function adminQuestionStats(
  deps: StatsDeps,
  adminId: string,
  filter: QuestionStatsFilter = {},
): Promise<{ questions: QuestionStatsRow[]; total: number; minAnswers: number }> {
  await requirePermission(deps, adminId, 'manage_questions');
  const config = await loadStatsConfig(deps.db);
  const params: unknown[] = [config.minAnswers];
  const where: string[] = ['true'];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (filter.language) add('q.language = ?', filter.language);
  if (filter.categoryId) add('q.category_id = ?', filter.categoryId);

  const having = [filter.includeFew ? 'n > 0' : 'enough'];
  if (filter.flag === 'suspicious') having.push('suspicious');
  if (filter.flag === 'negative_discrimination') having.push('d < 0');

  const base = `${statsCte(where.join(' AND '), '$1')} SELECT * FROM stats_rows WHERE ${having.join(' AND ')}`;
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200);
  const offset = Math.max(filter.offset ?? 0, 0);
  const order = ORDER[filter.sort ?? 'rate_desc'];
  const [list, count] = await Promise.all([
    deps.db.query<Record<string, any>>(`${base} ORDER BY ${order}, question_id LIMIT ${limit} OFFSET ${offset}`, params),
    deps.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM (${base}) x`, params),
  ]);
  return {
    total: count.rows[0]!.n,
    minAnswers: config.minAnswers,
    questions: list.rows.map((r) => ({
      questionId: r.question_id,
      categoryId: r.category_id,
      language: r.language,
      status: r.status,
      text: r.text,
      image: mapImage(r),
      answers: r.answers,
      correctIndex: r.correct_index,
      values: r.answer_values ?? null,
      stats: mapStats(r),
    })),
  };
}

/**
 * Übersicht über einen Zeitraum: mittlere Trefferquote der Spieler in Zufallspartien (die Kennzahl
 * für die Schwierigkeit des Spiels), Antworten je Spielmodus, Kategorien und die aktivsten Spieler.
 */
export async function adminStatsOverview(
  deps: StatsDeps,
  adminId: string,
  opts: { days?: number; language?: string } = {},
): Promise<StatsOverview> {
  await requirePermission(deps, adminId, 'manage_questions');
  const config = await loadStatsConfig(deps.db);
  const days = Math.min(Math.max(Math.round(opts.days ?? config.windowDays), 1), 3650);
  const now = nowOf(deps);
  const since = new Date(now.getTime() - days * DAY);
  const language = opts.language ?? null;
  // Antworten im Zeitraum aus Partien der gewählten Sprache. Die Kategorien teilen sich alle Sprachen,
  // `categories.language` sagt deshalb nichts darüber, in welcher Sprache gespielt wurde.
  const inPeriod = `answer_log l JOIN games g ON g.id = l.game_id
                    WHERE l.answered_at >= $1 AND ($2::text IS NULL OR g.language = $2)`;
  const window = `${inPeriod} AND ${WITH_RATE}`;

  const [players, modes, categories, top] = await Promise.all([
    deps.db.query<Record<string, any>>(
      `WITH p AS (
         SELECT l.account_id, avg(l.correct::int)::float8 AS rate
           FROM ${window} AND l.mode = 'random' AND l.account_id IS NOT NULL AND g.status <> 'cancelled'
          GROUP BY l.account_id HAVING count(DISTINCT l.game_id) >= $3)
       SELECT count(*)::int AS counted,
              percentile_cont(0.25) WITHIN GROUP (ORDER BY rate) AS p25,
              percentile_cont(0.5) WITHIN GROUP (ORDER BY rate) AS median,
              percentile_cont(0.75) WITHIN GROUP (ORDER BY rate) AS p75
         FROM p`,
      [since, language, config.minRandomGames],
    ),
    deps.db.query<Record<string, any>>(
      `SELECT l.mode, count(*)::int AS n, (count(*) FILTER (WHERE l.correct))::int AS c,
              (count(*) FILTER (WHERE l.choice IS NULL))::int AS timeouts
         FROM ${window} GROUP BY l.mode ORDER BY l.mode`,
      [since, language],
    ),
    deps.db.query<Record<string, any>>(
      `SELECT c.id, c.name, COALESCE(q.n, 0) AS questions, COALESCE(a.n, 0) AS n, COALESCE(a.rated, 0) AS rated,
              COALESCE(a.c, 0) AS c,
              COALESCE(o.offered, 0) AS offered, COALESCE(o.chosen, 0) AS chosen
         FROM categories c
         LEFT JOIN (SELECT category_id, count(*)::int AS n FROM questions
                     WHERE status = 'approved' AND (expires_at IS NULL OR expires_at > $3)
                       AND ($2::text IS NULL OR language = $2)
                     GROUP BY category_id) q ON q.category_id = c.id
         LEFT JOIN (SELECT l.category_id, count(*)::int AS n, (count(*) FILTER (WHERE ${WITH_RATE}))::int AS rated,
                           (count(*) FILTER (WHERE ${WITH_RATE} AND l.correct))::int AS c
                      FROM ${inPeriod} GROUP BY l.category_id) a ON a.category_id = c.id
         LEFT JOIN (SELECT x.cat, count(*)::int AS offered, (count(*) FILTER (WHERE x.cat = p.chosen))::int AS chosen
                      FROM category_picks p JOIN games g ON g.id = p.game_id
                     CROSS JOIN LATERAL unnest(p.offered) AS x(cat)
                     WHERE p.picked_at >= $1 AND ($2::text IS NULL OR g.language = $2)
                     GROUP BY x.cat) o ON o.cat = c.id
        ORDER BY c.position, c.id`,
      [since, language, now],
    ),
    deps.db.query<Record<string, any>>(
      `SELECT a.id, a.nickname, a.is_guest, a.elo, count(DISTINCT l.game_id)::int AS games,
              count(*)::int AS n, (count(*) FILTER (WHERE l.correct))::int AS c
         FROM answer_log l
         JOIN games g ON g.id = l.game_id
         JOIN accounts a ON a.id = l.account_id
        WHERE l.answered_at >= $1 AND ($2::text IS NULL OR g.language = $2) AND ${WITH_RATE} AND g.status <> 'cancelled'
        GROUP BY a.id ORDER BY count(*) DESC, a.id LIMIT 50`,
      [since, language],
    ),
  ]);

  const p = players.rows[0]!;
  return {
    since,
    config,
    players: { counted: p.counted, p25: p.p25, median: p.median, p75: p.p75 },
    answers: modes.rows.map((r) => ({ mode: r.mode, answers: r.n, rate: rate(r.c, r.n), timeouts: r.timeouts })),
    categories: categories.rows.map((r) => ({
      id: r.id,
      name: r.name,
      language: '',
      questions: r.questions,
      answers: r.n,
      rate: rate(r.c, r.rated),
      offered: r.offered,
      chosen: r.chosen,
    })),
    topPlayers: top.rows.map((r) => ({
      id: r.id,
      nickname: r.nickname,
      isGuest: r.is_guest,
      elo: r.elo,
      games: r.games,
      answers: r.n,
      rate: r.c / r.n,
    })),
  };
}
