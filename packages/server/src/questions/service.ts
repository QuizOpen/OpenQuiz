import {
  DEFAULT_REPORT_CONFIG,
  MAX_REPORT_COMMENT,
  REPORT_REASONS,
  TEXT_QUESTION_TYPE,
  adminStatusChange,
  canReviewSubmission,
  decideContribution as decisionEffects,
  questionTypeHasImage,
  ESTIMATE_QUESTION_TYPE,
  questionTypeIsOrdering,
  reportWeight,
  shouldLockQuestion,
  totalReportWeight,
  type ContributionKind,
  type Report,
  type ReportReason,
  type Role,
} from '@openquiz/core';
import type { Queryable } from '../db/types';
import { DEFAULT_GAMES_CONFIG } from '../games/types';
import { NEWS_CATEGORY_ID } from './news';
import { translateStored, type Language, type Message } from '../messages';
import { liftLock, lockIfCategoryStaysPlayable } from './locking';
import { ESTIMATE_COLUMNS, categoryType, insertVersion, loadVersion, mapContent, sameContent, validateContent } from './content';
import { IMAGE_COLUMNS, IMAGE_JOIN } from './images';
import { awardXp } from '../progression/xp';
import { loadQuestionStats } from '../stats/service';
import { getRoleInfo, loadThresholds, nowOf, requirePermission, roleSql } from './roles';
import {
  QuestionError,
  type AdminQuestion,
  type AdminQuestionOnly,
  type AdminQuestionSort,
  type ContributionItem,
  type OwnContributionItem,
  type ReportedQuestionItem,
  type MyContribution,
  type QuestionContent,
  type QuestionDeps,
  type QuestionInput,
  type QuestionStatus,
  type ReviewQueue,
  QUESTION_STATUSES,
} from './types';

/** Alle Kategorien in Anzeige-Reihenfolge. */
export async function listCategories(deps: Pick<QuestionDeps, 'db'>): Promise<{ id: string; name: string; questionType: string }[]> {
  const { rows } = await deps.db.query<{ id: string; name: string; questionType: string }>(
    'SELECT id, name, question_type AS "questionType" FROM categories ORDER BY position, name',
  );
  return rows;
}

// ---------------------------------------------------------------------------
// Fragen melden (alle Spieler, auch Gäste)
// ---------------------------------------------------------------------------

/**
 * Meldet eine Frage. Nur Fragen, die der Spieler im Spiel gesehen hat, können gemeldet werden.
 * Ab Gewicht 4 (siehe `DEFAULT_REPORT_CONFIG`) wird die Frage vorläufig gesperrt, außer ihre Kategorie
 * fiele damit aus dem Spiel. Pro Konto sind nur `maxReportsPerDay` Meldungen in 24 Stunden möglich.
 */
export async function reportQuestion(
  deps: QuestionDeps,
  accountId: string,
  questionId: string,
  reason: ReportReason,
  comment?: string,
): Promise<{ locked: boolean }> {
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) throw new QuestionError('invalid_input', 'Ungültiger Meldegrund');
  const now = nowOf(deps);
  return deps.db.transaction(async (tx) => {
    // Meldungen eines Kontos nacheinander, sonst kämen parallele Anfragen alle unter der Tagesgrenze durch.
    await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`report:${accountId}`]);
    const q = await tx.query<{
      status: QuestionStatus;
      category_id: string;
      language: string;
      protected_until: Date | null;
      reports_reset_at: Date | null;
    }>(
      'SELECT status, category_id, language, protected_until, reports_reset_at FROM questions WHERE id = $1 FOR UPDATE',
      [questionId],
    );
    const question = assertOpenQuestion(q.rows[0], 'Diese Frage kann nicht gemeldet werden');
    const seen = await tx.query('SELECT 1 FROM seen_questions WHERE account_id = $1 AND question_id = $2', [accountId, questionId]);
    if (!seen.rowCount) throw new QuestionError('not_seen', 'Du kannst nur Fragen melden, die du im Spiel gesehen hast');

    await assertReportLimit(tx, accountId, questionId, now);
    // Wer dieselbe Frage nochmal meldet, zählt nicht neu; ein neuer Kommentar ersetzt aber den alten.
    await recordReport(tx, questionId, accountId, reason, comment, now, 'keep');

    const reports = await loadReports(tx, questionId, question.reports_reset_at);
    const protectedUntil = question.protected_until ? new Date(question.protected_until).getTime() : null;
    const lock = shouldLockQuestion(reports, protectedUntil, now.getTime());
    if (question.status === 'locked') return { locked: true };
    if (!lock) return { locked: false };
    return { locked: await lockIfCategoryStaysPlayable(tx, { id: questionId, categoryId: question.category_id, language: question.language }, minPlayable(deps), now) };
  });
}

/** Eine Frage, die Spieler melden oder korrigieren dürfen: freigegeben oder gesperrt. */
function assertOpenQuestion<T extends { status: QuestionStatus }>(question: T | undefined, message: Message): T {
  if (!question || (question.status !== 'approved' && question.status !== 'locked')) throw new QuestionError('not_found', message);
  return question;
}

/** Mindestmenge an Fragen, ab der eine Kategorie spielbar ist (siehe `playable.ts`). */
const minPlayable = (deps: QuestionDeps): number => deps.minQuestionsPerCategory ?? DEFAULT_GAMES_CONFIG.minQuestionsPerCategory;

/**
 * Legt die Meldung eines Kontos zu einer Frage an. Wer dieselbe Frage nochmal meldet, zählt nicht neu, außer die
 * frühere Meldung ist durch Freigabe oder Korrektur erledigt: Dann ersetzt eine neue sie. Bei
 * `keep` bleibt ein vorhandener Kommentar, wenn der neue leer ist; bei `replace` ersetzt der neue den alten.
 */
async function recordReport(
  tx: Queryable,
  questionId: string,
  reporterId: string,
  reason: ReportReason,
  comment: string | undefined,
  now: Date,
  onRepeat: 'keep' | 'replace',
): Promise<void> {
  const onConflict = onRepeat === 'keep' ? 'coalesce(EXCLUDED.comment, question_reports.comment)' : 'EXCLUDED.comment';
  await tx.query(
    `DELETE FROM question_reports r USING questions q
      WHERE r.question_id = $1 AND r.reporter_id = $2 AND q.id = r.question_id AND r.created_at <= q.reports_reset_at`,
    [questionId, reporterId],
  );
  await tx.query(
    `INSERT INTO question_reports (question_id, reporter_id, reason, created_at, comment)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (question_id, reporter_id) DO UPDATE SET comment = ${onConflict}`,
    [questionId, reporterId, reason, now, comment?.trim().slice(0, MAX_REPORT_COMMENT) || null],
  );
}

/** Wirft, wenn das Konto sein Tageskontingent an Meldungen verbraucht hat. Eine noch offene eigene Meldung zählt nicht neu. */
async function assertReportLimit(tx: Queryable, accountId: string, questionId: string, now: Date): Promise<void> {
  const limit = DEFAULT_REPORT_CONFIG.maxReportsPerDay;
  const { rows } = await tx.query<{ n: number; repeated: boolean }>(
    `SELECT count(*) FILTER (WHERE r.created_at > $3)::int AS n,
            coalesce(bool_or(r.question_id = $2 AND (q.reports_reset_at IS NULL OR r.created_at > q.reports_reset_at)), false) AS repeated
       FROM question_reports r JOIN questions q ON q.id = r.question_id WHERE r.reporter_id = $1`,
    [accountId, questionId, new Date(now.getTime() - 86_400_000)],
  );
  if (!rows[0]!.repeated && rows[0]!.n >= limit) {
    throw new QuestionError('limit_reached', 'Du kannst höchstens {limit} Fragen am Tag melden. Bitte versuch es später wieder.', { limit });
  }
}

/** Offene Meldungen einer Frage, älteste zuerst, mit dem, was Admins über den Melder sehen. */
async function loadReports(
  tx: Queryable,
  questionId: string,
  since: Date | null,
): Promise<(Report & { nickname: string; createdAt: Date; comment: string | null })[]> {
  const { rows } = await tx.query<Record<string, any>>(
    `SELECT r.reporter_id, r.reason, r.created_at, r.comment, a.nickname, a.is_guest, a.games_played
       FROM question_reports r JOIN accounts a ON a.id = r.reporter_id
      WHERE r.question_id = $1 AND ($2::timestamptz IS NULL OR r.created_at > $2)
      ORDER BY r.created_at, r.reporter_id`,
    [questionId, since],
  );
  return rows.map((r) => ({
    reporterId: r.reporter_id,
    reporterIsGuest: r.is_guest,
    reporterGamesPlayed: r.games_played,
    reason: r.reason,
    nickname: r.nickname,
    createdAt: new Date(r.created_at),
    comment: r.comment,
  }));
}

// ---------------------------------------------------------------------------
// Beiträge einreichen (Autoren)
// ---------------------------------------------------------------------------

async function assertPendingLimit(deps: QuestionDeps, tx: Queryable, authorId: string): Promise<void> {
  const limit = deps.maxPendingPerAuthor ?? 10;
  const { rows } = await tx.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM contributions WHERE author_id = $1 AND status = 'pending'",
    [authorId],
  );
  if ((rows[0]?.n ?? 0) >= limit) {
    throw new QuestionError('limit_reached', 'Du hast schon {limit} Beiträge in Prüfung. Bitte warte, bis einige bearbeitet sind.', { limit });
  }
}

/** Reicht eine neue Frage zur Prüfung ein. */
export async function submitQuestion(
  deps: QuestionDeps,
  authorId: string,
  categoryId: string,
  input: QuestionInput,
  /** Sprache der Frage ('de' oder 'en'); sie wird nur in Partien dieser Sprache gestellt. */
  language = 'de',
): Promise<{ contributionId: string; questionId: string }> {
  if (language !== 'de' && language !== 'en') throw new QuestionError('invalid_input', 'Unbekannte Sprache');
  await requirePermission(deps, authorId, 'submit_question');
  const content = validateContent({ ...input, estimate: null });
  const now = nowOf(deps);
  return deps.db.transaction(async (tx) => {
    const type = await categoryType(tx, categoryId);
    if (!type) throw new QuestionError('invalid_input', 'Unbekannte Kategorie');
    // Aktuelle Fragen kommen nur aus den Wochenausgaben; ein Spieler kann ihre Quelle nicht prüfen. Und Fragen
    // anderer Fragetypen, etwa mit Bild, legt nur das Projekt an.
    if (categoryId === NEWS_CATEGORY_ID || type !== TEXT_QUESTION_TYPE) throw new QuestionError('forbidden', 'In dieser Kategorie kannst du keine Fragen einreichen');
    await assertPendingLimit(deps, tx, authorId);
    const q = await tx.query<{ id: string }>(
      `INSERT INTO questions (category_id, language, status, origin, created_by, created_at)
       VALUES ($1, $4, 'pending', 'user', $2, $3) RETURNING id`,
      [categoryId, authorId, now, language],
    );
    const questionId = q.rows[0]!.id;
    await insertVersion(tx, questionId, 1, content, authorId, now);
    const c = await tx.query<{ id: string }>(
      `INSERT INTO contributions (kind, question_id, version, author_id, created_at)
       VALUES ('new_question', $1, 1, $2, $3) RETURNING id`,
      [questionId, authorId, now],
    );
    return { contributionId: c.rows[0]!.id, questionId };
  });
}

/** Prüft eine neue Fassung einer Frage: Bild und Art (vier Antworten, Regler oder Reihenfolge) bleiben, wie sie sind. */
function validateEdit(input: QuestionInput, current: QuestionContent): QuestionContent {
  if (Boolean(input.estimate) !== Boolean(current.estimate)) {
    throw new QuestionError('invalid_input', 'Die Frage passt nicht zum Fragetyp der Kategorie');
  }
  return validateContent({ ...input, values: input.values ?? current.values }, current.image, current.values !== null);
}

/** Schlägt eine Korrektur für eine bestehende Frage vor. Aktuelle Fragen laufen über `submitCorrection`. */
export async function proposeCorrection(
  deps: QuestionDeps,
  authorId: string,
  questionId: string,
  input: QuestionInput,
): Promise<{ contributionId: string }> {
  await requirePermission(deps, authorId, 'propose_correction');
  const now = nowOf(deps);
  return deps.db.transaction(async (tx) => {
    const q = await tx.query<{ status: QuestionStatus; current_version: number; category_id: string }>(
      'SELECT status, current_version, category_id FROM questions WHERE id = $1 FOR UPDATE',
      [questionId],
    );
    const question = assertOpenQuestion(q.rows[0], 'Diese Frage kann nicht korrigiert werden');
    if (question.category_id === NEWS_CATEGORY_ID) throw new QuestionError('forbidden', 'Diese Frage kann nicht korrigiert werden');
    await assertPendingLimit(deps, tx, authorId);
    const mine = await tx.query(
      "SELECT 1 FROM contributions WHERE question_id = $1 AND author_id = $2 AND status = 'pending' AND kind = 'correction'",
      [questionId, authorId],
    );
    if (mine.rowCount) throw new QuestionError('invalid_state', 'Du hast für diese Frage schon eine Korrektur eingereicht');

    const current = await loadVersion(tx, questionId, question.current_version);
    const content = validateEdit(input, current);
    if (sameContent(current, content)) {
      throw new QuestionError('invalid_input', 'Die Korrektur ändert nichts');
    }
    const next = await tx.query<{ v: number }>(
      'SELECT max(version) + 1 AS v FROM question_versions WHERE question_id = $1',
      [questionId],
    );
    const version = Number(next.rows[0]!.v);
    await insertVersion(tx, questionId, version, content, authorId, now);
    const c = await tx.query<{ id: string }>(
      `INSERT INTO contributions (kind, question_id, version, author_id, created_at)
       VALUES ('correction', $1, $2, $3, $4) RETURNING id`,
      [questionId, version, authorId, now],
    );
    return { contributionId: c.rows[0]!.id };
  });
}

/**
 * Nimmt einen Korrekturvorschlag entgegen, auch für aktuelle Fragen. Dort gibt es keinen Beitrag zur Prüfung durch
 * andere Spieler, denn niemand außer der Quelle kann beurteilen, was stimmt. Die Frage wird stattdessen gesperrt
 * wie bei einer Meldung (nur nicht, wenn die Kategorie dadurch nicht mehr spielbar wäre), und der Vorschlag steht
 * als Meldung im Review; ein Admin korrigiert die Frage dort oder entfernt sie.
 */
export async function submitCorrection(
  deps: QuestionDeps,
  authorId: string,
  questionId: string,
  input: QuestionInput,
): Promise<{ contributionId: string | null; locked: boolean }> {
  const category = await deps.db.query<{ category_id: string }>('SELECT category_id FROM questions WHERE id = $1', [questionId]);
  if (category.rows[0]?.category_id !== NEWS_CATEGORY_ID) return { ...(await proposeCorrection(deps, authorId, questionId, input)), locked: false };

  await requirePermission(deps, authorId, 'propose_correction');
  const content = validateContent({ ...input, estimate: null });
  const now = nowOf(deps);
  const locked = await deps.db.transaction(async (tx) => {
    const q = await tx.query<{ status: QuestionStatus; current_version: number; language: string }>(
      'SELECT status, current_version, language FROM questions WHERE id = $1 FOR UPDATE',
      [questionId],
    );
    const question = assertOpenQuestion(q.rows[0], 'Diese Frage kann nicht korrigiert werden');
    // Die Quelle kann ein Spieler nicht ändern; das Formular schickt sie nicht mit.
    const current = await loadVersion(tx, questionId, question.current_version);
    if (sameContent(current, { ...content, source: current.source })) {
      throw new QuestionError('invalid_input', 'Die Korrektur ändert nichts');
    }
    await assertReportLimit(tx, authorId, questionId, now);
    // Die richtige Antwort steht vorn: Der Kommentar ist auf MAX_REPORT_COMMENT begrenzt, abgeschnitten wird so
    // höchstens die Frage.
    const answers = [`✔ ${content.answers[content.correctIndex]}`, ...content.answers.filter((_, i) => i !== content.correctIndex)];
    await recordReport(tx, questionId, authorId, 'wrong_answer', `${answers.join(' | ')} — ${content.text}`, now, 'replace');
    if (question.status === 'locked') return true;
    return lockIfCategoryStaysPlayable(tx, { id: questionId, categoryId: NEWS_CATEGORY_ID, language: question.language }, minPlayable(deps), now);
  });
  return { contributionId: null, locked };
}

export async function listMyContributions(deps: QuestionDeps, accountId: string, language: Language = 'de'): Promise<MyContribution[]> {
  const { rows } = await deps.db.query<Record<string, any>>(
    `SELECT c.id, c.kind, c.status, c.question_id, c.review_note, c.created_at, v.text
       FROM contributions c JOIN question_versions v ON v.question_id = c.question_id AND v.version = c.version
      WHERE c.author_id = $1 ORDER BY c.created_at DESC LIMIT 100`,
    [accountId],
  );
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    status: r.status,
    questionId: r.question_id,
    text: r.text,
    reviewNote: r.review_note ? translateStored(r.review_note, language) : null,
    createdAt: new Date(r.created_at),
  }));
}

// ---------------------------------------------------------------------------
// Review (Reviewer und Admins)
// ---------------------------------------------------------------------------

/** Gemeldet (Tabelle `q`): gesperrt, oder im Spiel mit Meldungen seit der letzten Prüfung. */
const REPORTED_QUESTION = `(q.status = 'locked'
  OR (q.status = 'approved' AND EXISTS (
       SELECT 1 FROM question_reports r
        WHERE r.question_id = q.id AND (q.reports_reset_at IS NULL OR r.created_at > q.reports_reset_at))))`;

/** Wie viele Einträge die Review-Seite für diesen Prüfer hat: fremde Beiträge und gemeldete Fragen. */
export async function countReviewTasks(deps: QuestionDeps, reviewerId: string): Promise<{ count: number }> {
  await requirePermission(deps, reviewerId, 'review_submission');
  const { rows } = await deps.db.query<{ n: number }>(
    `SELECT ((SELECT count(*) FROM contributions WHERE status = 'pending' AND author_id <> $1)
           + (SELECT count(*) FROM questions q WHERE ${REPORTED_QUESTION}))::int AS n`,
    [reviewerId],
  );
  return { count: rows[0]!.n };
}

/** So viele Beiträge und so viele gemeldete Fragen zeigt die Review-Seite höchstens; der Hinweistext nennt die Zahl. */
const REVIEW_QUEUE_LIMIT = 100;

export async function getReviewQueue(deps: QuestionDeps, reviewerId: string): Promise<ReviewQueue> {
  const role = await requirePermission(deps, reviewerId, 'review_submission');
  const { rows } = await deps.db.query<Record<string, any>>(
    `SELECT c.id, c.kind, c.question_id, c.version, c.created_at, q.category_id, q.language, q.current_version,
            a.id AS author_id, a.nickname
       FROM contributions c
       JOIN questions q ON q.id = c.question_id
       JOIN accounts a ON a.id = c.author_id
      WHERE c.status = 'pending' AND c.author_id <> $1
      ORDER BY c.created_at, c.id LIMIT ${REVIEW_QUEUE_LIMIT + 1}`,
    [reviewerId],
  );
  const contributions: ContributionItem[] = [];
  for (const r of rows.slice(0, REVIEW_QUEUE_LIMIT)) {
    contributions.push({
      id: r.id,
      kind: r.kind,
      questionId: r.question_id,
      categoryId: r.category_id,
      language: r.language,
      author: { id: r.author_id, nickname: r.nickname },
      createdAt: new Date(r.created_at),
      proposed: await loadVersion(deps.db, r.question_id, r.version),
      current: r.kind === 'correction' ? await loadVersion(deps.db, r.question_id, r.current_version) : null,
      stats: null,
    });
  }

  // Gesperrte Fragen und Fragen mit offenen Meldungen unterhalb der Sperrschwelle. Das Gewicht steht erst unten
  // fest; die Vorauswahl nimmt darum gesperrte und oft gemeldete zuerst.
  const reported = await deps.db.query<Record<string, any>>(
    `SELECT q.id, q.category_id, q.language, q.current_version, q.reports_reset_at, q.status
       FROM questions q
      WHERE ${REPORTED_QUESTION}
      ORDER BY (q.status = 'locked') DESC,
               (SELECT count(*) FROM question_reports r
                 WHERE r.question_id = q.id AND (q.reports_reset_at IS NULL OR r.created_at > q.reports_reset_at)) DESC,
               q.id
      LIMIT ${REVIEW_QUEUE_LIMIT * 2}`,
  );
  const corrections = await deps.db.query<{ question_id: string; others: number; mine: boolean }>(
    `SELECT question_id, count(*) FILTER (WHERE author_id <> $2)::int AS others, bool_or(author_id = $2) AS mine
       FROM contributions
      WHERE status = 'pending' AND kind = 'correction' AND question_id = ANY($1::uuid[])
      GROUP BY question_id`,
    [reported.rows.map((q) => q.id), reviewerId],
  );
  const pendingByQuestion = new Map(corrections.rows.map((r) => [r.question_id, r]));
  const reportedQuestions: ReportedQuestionItem[] = [];
  for (const q of reported.rows) {
    const reports = await loadReports(deps.db, q.id, q.reports_reset_at);
    const counts = new Map<ReportReason, number>();
    for (const rep of reports) counts.set(rep.reason, (counts.get(rep.reason) ?? 0) + 1);
    reportedQuestions.push({
      questionId: q.id,
      categoryId: q.category_id,
      language: q.language,
      content: await loadVersion(deps.db, q.id, q.current_version),
      locked: q.status === 'locked',
      reports: [...counts.entries()].map(([reason, count]) => ({ reason, count })),
      reportCount: reports.length,
      comments: reports.flatMap((r) => (r.comment ? [{ reason: r.reason, text: r.comment }] : [])),
      // Nur Admins: Wer gemeldet hat, geht Reviewer nichts an, die meisten bekommen die Rolle von selbst.
      reporters:
        role === 'admin'
          ? reports.map((r) => ({
              nickname: r.nickname,
              isGuest: r.reporterIsGuest,
              gamesPlayed: r.reporterGamesPlayed,
              reason: r.reason,
              weight: reportWeight(r),
              reportedAt: r.createdAt,
              comment: r.comment,
            }))
          : null,
      weight: totalReportWeight(reports),
      pendingCorrections: pendingByQuestion.get(q.id)?.others ?? 0,
      ownCorrectionPending: pendingByQuestion.get(q.id)?.mine ?? false,
      stats: null,
    });
  }
  // Gesperrte zuerst, dann nach Gewicht und Zahl der Meldungen.
  reportedQuestions.sort(
    (x, y) =>
      Number(y.locked) - Number(x.locked) ||
      y.weight - x.weight ||
      y.reportCount - x.reportCount ||
      (x.questionId < y.questionId ? -1 : 1),
  );
  const shown = reportedQuestions.slice(0, REVIEW_QUEUE_LIMIT);
  // Bei Korrekturen und Meldungen hilft, wie die Frage bisher beantwortet wurde.
  const stats = await loadQuestionStats(deps.db, [
    ...contributions.filter((c) => c.kind === 'correction').map((c) => c.questionId),
    ...shown.map((q) => q.questionId),
  ]);
  for (const c of contributions) if (c.kind === 'correction') c.stats = stats.get(c.questionId) ?? null;
  for (const q of shown) q.stats = stats.get(q.questionId) ?? null;
  const mine = await deps.db.query<Record<string, any>>(
    `SELECT c.id, c.kind, c.question_id, c.version, c.created_at, q.category_id, q.language, q.current_version
       FROM contributions c JOIN questions q ON q.id = c.question_id
      WHERE c.status = 'pending' AND c.author_id = $1
      ORDER BY c.created_at, c.id LIMIT 100`,
    [reviewerId],
  );
  const own: OwnContributionItem[] = [];
  for (const r of mine.rows) {
    own.push({
      id: r.id,
      kind: r.kind,
      categoryId: r.category_id,
      language: r.language,
      createdAt: new Date(r.created_at),
      proposed: await loadVersion(deps.db, r.question_id, r.version),
      current: r.kind === 'correction' ? await loadVersion(deps.db, r.question_id, r.current_version) : null,
    });
  }
  const truncated = rows.length > REVIEW_QUEUE_LIMIT || reportedQuestions.length > REVIEW_QUEUE_LIMIT;
  return { contributions, own, reportedQuestions: shown, truncated };
}

/** Gibt einen Beitrag frei oder lehnt ihn ab. */
export async function decideContribution(
  deps: QuestionDeps,
  reviewerId: string,
  contributionId: string,
  decision: 'accept' | 'reject',
  note?: string,
): Promise<void> {
  const role = await requirePermission(deps, reviewerId, 'review_submission');
  const now = nowOf(deps);
  await deps.db.transaction(async (tx) => {
    const res = await tx.query<ContributionRow>(
      'SELECT id, kind, question_id, version, author_id, status FROM contributions WHERE id = $1 FOR UPDATE',
      [contributionId],
    );
    const c = res.rows[0];
    if (!c) throw new QuestionError('not_found', 'Beitrag nicht gefunden');
    if (c.status !== 'pending') throw new QuestionError('invalid_state', 'Dieser Beitrag wurde schon entschieden');
    if (!canReviewSubmission(role, reviewerId, c.author_id)) {
      throw new QuestionError('forbidden', 'Eigene Beiträge darfst du nicht selbst freigeben');
    }
    await applyDecision(tx, c, reviewerId, decision === 'accept', note, now);
  });
}

/**
 * Ein Admin übernimmt seine eigene Korrektur oder zieht sie zurück. Das ist eine Handlung des Autors,
 * keine Prüfung: kein Prüfer, kein XP, keine Zählung (ADR 0001). Über fremde Beiträge entscheidet das Review.
 */
export async function adminResolveOwnCorrection(
  deps: QuestionDeps,
  adminId: string,
  contributionId: string,
  decision: 'apply' | 'withdraw',
): Promise<void> {
  await requirePermission(deps, adminId, 'manage_questions');
  const now = nowOf(deps);
  await deps.db.transaction(async (tx) => {
    const res = await tx.query<ContributionRow>(
      'SELECT id, kind, question_id, version, author_id, status FROM contributions WHERE id = $1 FOR UPDATE',
      [contributionId],
    );
    const c = res.rows[0];
    if (!c || c.kind !== 'correction') throw new QuestionError('not_found', 'Beitrag nicht gefunden');
    if (c.status !== 'pending') throw new QuestionError('invalid_state', 'Dieser Beitrag wurde schon entschieden');
    if (c.author_id !== adminId) throw new QuestionError('forbidden', 'Fremde Korrekturen entscheidest du im Review');
    const apply = decision === 'apply';
    await applyDecision(tx, c, adminId, apply, (apply ? 'Vom Autor (Admin) direkt übernommen' : 'Vom Autor (Admin) zurückgezogen') satisfies Message, now);
  });
}

interface ContributionRow {
  id: string;
  kind: ContributionKind;
  question_id: string;
  version: number;
  author_id: string;
  status: string;
}

/**
 * Schreibt die Entscheidung über einen Beitrag fest (Review oder direkte Admin-Aktion).
 * Was sie bewirkt, berechnet core `decideContribution`; hier wird es nur gespeichert.
 */
async function applyDecision(
  tx: Queryable,
  c: ContributionRow,
  actorId: string,
  accepted: boolean,
  note: string | undefined,
  now: Date,
): Promise<void> {
  const effects = decisionEffects({ kind: c.kind, authorId: c.author_id, actorId, accepted });
  await tx.query(
    `UPDATE contributions SET status = $2, reviewer_id = $3, review_note = $4, decided_at = $5 WHERE id = $1`,
    [c.id, effects.status, effects.reviewerId, note?.trim().slice(0, 500) || null, now],
  );
  if (effects.counts) {
    const column = effects.counts === 'accepted' ? 'accepted_contributions' : 'rejected_contributions';
    await tx.query(`UPDATE accounts SET ${column} = ${column} + 1 WHERE id = $1`, [c.author_id]);
  }
  if (effects.xp) await awardXp(tx, c.author_id, effects.xp.amount, effects.xp.reason, now);
  if (effects.questionStatus) {
    await tx.query('UPDATE questions SET status = $2 WHERE id = $1', [c.question_id, effects.questionStatus]);
  }
  if (effects.appliesCorrection) await applyVersion(tx, c.question_id, c.version, now);
}

/**
 * Setzt eine Version als aktuelle Fassung. Die offenen Meldungen galten der alten und sind damit erledigt;
 * eine gesperrte Frage wird dadurch wieder freigegeben. Offene Korrekturen auf der alten Fassung sind überholt und
 * zählen nicht gegen die Autoren (eine gerade angenommene ist nicht mehr offen).
 */
async function applyVersion(tx: Queryable, questionId: string, version: number, now: Date): Promise<void> {
  const { rows } = await tx.query<{ status: QuestionStatus }>(
    'UPDATE questions SET current_version = $2 WHERE id = $1 RETURNING status',
    [questionId, version],
  );
  if (rows[0]?.status === 'locked') await liftLock(tx, questionId, now);
  else await tx.query('UPDATE questions SET reports_reset_at = $2 WHERE id = $1', [questionId, now]);
  await tx.query(
    `UPDATE contributions SET status = 'rejected', review_note = $3, decided_at = $2
      WHERE question_id = $1 AND status = 'pending' AND kind = 'correction'`,
    [questionId, now, 'Durch eine neuere Fassung ersetzt' satisfies Message],
  );
}

/**
 * Erledigt die offenen Meldungen einer Frage: Eine gesperrte Frage geht wieder ins Spiel und ist
 * 30 Tage vor erneuter Sperre geschützt. Bei einer nicht gesperrten Frage werden die Meldungen nur
 * verworfen (ohne Schutzfrist).
 */
export async function releaseLockedQuestion(deps: QuestionDeps, reviewerId: string, questionId: string): Promise<void> {
  await requirePermission(deps, reviewerId, 'review_submission');
  const now = nowOf(deps);
  await deps.db.transaction(async (tx) => {
    const q = await tx.query<{ status: QuestionStatus; reports_reset_at: Date | null }>(
      'SELECT status, reports_reset_at FROM questions WHERE id = $1 FOR UPDATE',
      [questionId],
    );
    const question = q.rows[0];
    if (!question) throw new QuestionError('not_found', 'Frage nicht gefunden');
    if (question.status === 'locked') {
      await liftLock(tx, questionId, now);
      return;
    }
    const open = question.status === 'approved' ? await loadReports(tx, questionId, question.reports_reset_at) : [];
    if (!open.length) throw new QuestionError('invalid_state', 'Die Frage hat keine offenen Meldungen');
    await tx.query('UPDATE questions SET reports_reset_at = $2 WHERE id = $1', [questionId, now]);
  });
}

// ---------------------------------------------------------------------------
// Administration (nur Admins)
// ---------------------------------------------------------------------------

export interface AdminQuestionFilter {
  status?: QuestionStatus;
  categoryId?: string;
  search?: string;
  language?: string;
  sort?: AdminQuestionSort;
  only?: AdminQuestionOnly;
  limit?: number;
  offset?: number;
}

const QUESTION_ORDER: Record<AdminQuestionSort, string> = {
  newest: 'q.created_at DESC',
  oldest: 'q.created_at ASC',
  plays_desc: 'plays DESC, q.created_at DESC',
  plays_asc: 'plays ASC, q.created_at DESC',
  reports: 'report_count DESC, q.created_at DESC',
};

export async function adminListQuestions(
  deps: QuestionDeps,
  adminId: string,
  filter: AdminQuestionFilter = {},
): Promise<{ questions: AdminQuestion[]; total: number }> {
  await requirePermission(deps, adminId, 'manage_questions');
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (filter.status) add('q.status = ?', filter.status);
  if (filter.categoryId) add('q.category_id = ?', filter.categoryId);
  if (filter.language) add('q.language = ?', filter.language);
  if (filter.search) {
    // Fragetext oder eine der Antworten.
    params.push(`%${filter.search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
    const matches = `ILIKE $${params.length} ESCAPE '\\'`;
    where.push(`(v.text ${matches} OR EXISTS (SELECT 1 FROM unnest(v.answers) AS answer WHERE answer ${matches}))`);
  }
  if (filter.only === 'reported') where.push(REPORTED_QUESTION);
  if (filter.only === 'correction') {
    where.push("EXISTS (SELECT 1 FROM contributions c WHERE c.question_id = q.id AND c.status = 'pending' AND c.kind = 'correction')");
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const from = `FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version ${clause}`;

  const total = await deps.db.query<{ n: number }>(`SELECT count(*)::int AS n ${from}`, params);
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200);
  const offset = Math.max(filter.offset ?? 0, 0);
  // Eine Runde hat je Frage eine Zeile pro antwortendem Spieler, deshalb zählen die Runden, nicht die Zeilen.
  const { rows } = await deps.db.query<Record<string, any>>(
    `SELECT q.id, q.category_id, q.language, q.status, q.origin, q.created_at, v.text, v.answers, v.correct_index, v.source,
            v.answer_values, ${ESTIMATE_COLUMNS}, ${IMAGE_COLUMNS},
            (SELECT count(*)::int FROM question_reports r WHERE r.question_id = q.id) AS report_count,
            COALESCE(p.n, 0) AS plays
       FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
       ${IMAGE_JOIN}
       LEFT JOIN (SELECT question_id, count(DISTINCT (game_id, round_index))::int AS n
                    FROM answer_log GROUP BY question_id) p ON p.question_id = q.id
       ${clause}
      ORDER BY ${QUESTION_ORDER[filter.sort ?? 'newest']}, q.id LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
  const stats = await loadQuestionStats(deps.db, rows.map((r) => r.id));
  const pending = await deps.db.query<Record<string, any>>(
    `SELECT c.id, c.question_id, c.author_id, a.nickname, v.text, v.answers, v.correct_index, v.source, v.answer_values, ${ESTIMATE_COLUMNS}, ${IMAGE_COLUMNS}
       FROM contributions c
       JOIN accounts a ON a.id = c.author_id
       JOIN question_versions v ON v.question_id = c.question_id AND v.version = c.version
       ${IMAGE_JOIN}
      WHERE c.status = 'pending' AND c.kind = 'correction' AND c.question_id = ANY($1::uuid[])
      ORDER BY c.created_at, c.id`,
    [rows.map((r) => r.id)],
  );
  return {
    total: total.rows[0]!.n,
    questions: rows.map((r) => ({
      id: r.id,
      categoryId: r.category_id,
      language: r.language,
      status: r.status,
      origin: r.origin,
      content: mapContent(r),
      reportCount: r.report_count,
      corrections: pending.rows
        .filter((c) => c.question_id === r.id)
        .map((c) => ({ id: c.id, own: c.author_id === adminId, author: c.nickname, proposed: mapContent(c) })),
      plays: r.plays,
      stats: stats.get(r.id) ?? null,
      createdAt: new Date(r.created_at),
    })),
  };
}

/** Admins bearbeiten Fragen direkt; es entsteht eine neue Version, die sofort gilt. */
export async function adminEditQuestion(
  deps: QuestionDeps,
  adminId: string,
  questionId: string,
  input: QuestionInput & { categoryId?: string },
): Promise<void> {
  await requirePermission(deps, adminId, 'manage_questions');
  const now = nowOf(deps);
  await deps.db.transaction(async (tx) => {
    const q = await tx.query<{ category_id: string; current_version: number }>(
      'SELECT category_id, current_version FROM questions WHERE id = $1 FOR UPDATE',
      [questionId],
    );
    const question = q.rows[0];
    if (!question) throw new QuestionError('not_found', 'Frage nicht gefunden');
    const current = await loadVersion(tx, questionId, question.current_version);
    const content = validateEdit(input, current);
    if (input.categoryId && input.categoryId !== question.category_id) {
      const type = await categoryType(tx, input.categoryId);
      if (!type) throw new QuestionError('invalid_input', 'Unbekannte Kategorie');
      // Sonst bekäme eine Oberfläche in dieser Kategorie ein Bild, das sie nicht zeigen kann, oder keines, wo eines
      // hingehört; ebenso bei Regler und Werten.
      if (
        questionTypeHasImage(type) !== Boolean(current.image) ||
        (type === ESTIMATE_QUESTION_TYPE) !== Boolean(current.estimate) ||
        questionTypeIsOrdering(type) !== (current.values !== null)
      ) {
        throw new QuestionError('invalid_input', 'Die Frage passt nicht zum Fragetyp der Kategorie');
      }
      await tx.query('UPDATE questions SET category_id = $2 WHERE id = $1', [questionId, input.categoryId]);
    }
    // Neue Version nur, wenn sich der Inhalt wirklich ändert.
    if (sameContent(current, content)) return;
    const next = await tx.query<{ v: number }>('SELECT max(version) + 1 AS v FROM question_versions WHERE question_id = $1', [questionId]);
    const version = Number(next.rows[0]!.v);
    await insertVersion(tx, questionId, version, content, adminId, now);
    await applyVersion(tx, questionId, version, now);
  });
}

/**
 * Setzt den Status einer Frage direkt (nur Admins). Hängt an der Frage eine offene Einreichung, wird sie
 * mit entschieden: Freigabe nimmt sie an (mit XP für den Autor), Entfernen lehnt sie ab. „In Prüfung“
 * geht nur, solange eine Einreichung offen ist – sonst taucht die Frage in keiner Liste auf.
 */
export async function adminSetQuestionStatus(
  deps: QuestionDeps,
  adminId: string,
  questionId: string,
  status: QuestionStatus,
): Promise<void> {
  if (!QUESTION_STATUSES.includes(status)) throw new QuestionError('invalid_input', 'Unbekannter Status');
  await requirePermission(deps, adminId, status === 'removed' ? 'delete_question' : 'manage_questions');
  const now = nowOf(deps);
  await deps.db.transaction(async (tx) => {
    const q = await tx.query<{ status: QuestionStatus }>('SELECT status FROM questions WHERE id = $1 FOR UPDATE', [questionId]);
    const current = q.rows[0];
    if (!current) throw new QuestionError('not_found', 'Frage nicht gefunden');
    const open = await tx.query<ContributionRow>(
      `SELECT id, kind, question_id, version, author_id, status FROM contributions
        WHERE question_id = $1 AND kind = 'new_question' AND status = 'pending' FOR UPDATE`,
      [questionId],
    );
    const submission = open.rows[0];
    const change = adminStatusChange(current.status, status, Boolean(submission));
    switch (change.kind) {
      case 'not_allowed':
        throw new QuestionError('invalid_state', '„In Prüfung“ ist nur für eingereichte Fragen mit offenem Beitrag möglich');
      case 'decide_submission': {
        const own = submission!.author_id === adminId;
        const note: Message = own ? (change.accepted ? 'Vom Autor (Admin) direkt aktiviert' : 'Vom Autor (Admin) zurückgezogen') : 'Vom Admin direkt entschieden';
        await applyDecision(tx, submission!, adminId, change.accepted, note, now);
        return;
      }
      case 'release_lock':
        await liftLock(tx, questionId, now);
        return;
      case 'set_status':
        await tx.query('UPDATE questions SET status = $2 WHERE id = $1', [questionId, change.status]);
    }
  });
}

/** Admin-Rechte vergeben oder entziehen. Der letzte Admin kann sich nicht selbst entmachten. */
export async function setAdminFlag(deps: QuestionDeps, adminId: string, targetId: string, isAdmin: boolean): Promise<void> {
  await requirePermission(deps, adminId, 'manage_users');
  await deps.db.transaction(async (tx) => {
    const target = await tx.query<{ is_guest: boolean }>('SELECT is_guest FROM accounts WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [targetId]);
    if (!target.rows[0]) throw new QuestionError('not_found', 'Konto nicht gefunden');
    if (isAdmin && target.rows[0].is_guest) throw new QuestionError('invalid_input', 'Gäste können keine Admins sein');
    if (!isAdmin) {
      const others = await tx.query<{ n: number }>('SELECT count(*)::int AS n FROM accounts WHERE is_admin AND id <> $1', [targetId]);
      if (others.rows[0]!.n === 0) throw new QuestionError('invalid_state', 'Es muss mindestens ein Admin bleiben');
    }
    await tx.query('UPDATE accounts SET is_admin = $2 WHERE id = $1', [targetId, isAdmin]);
  });
}

/** Zum Reviewer ernennen oder die Ernennung zurücknehmen. Wer die Voraussetzungen selbst erfüllt, bleibt Reviewer. */
export async function setReviewerFlag(deps: QuestionDeps, adminId: string, targetId: string, isReviewer: boolean): Promise<void> {
  await requirePermission(deps, adminId, 'manage_users');
  await deps.db.transaction(async (tx) => {
    const target = await tx.query<{ is_guest: boolean }>('SELECT is_guest FROM accounts WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [targetId]);
    if (!target.rows[0]) throw new QuestionError('not_found', 'Konto nicht gefunden');
    if (isReviewer && target.rows[0].is_guest) throw new QuestionError('invalid_input', 'Gäste können keine Reviewer sein');
    await tx.query('UPDATE accounts SET is_reviewer = $2 WHERE id = $1', [targetId, isReviewer]);
  });
}

export interface AdminAccount {
  id: string;
  nickname: string;
  email: string | null;
  isGuest: boolean;
  isAdmin: boolean;
  /** Zum Reviewer ernannt; `role` kann auch ohne das `reviewer` sein. */
  isReviewer: boolean;
  role: Role;
  gamesPlayed: number;
  createdAt: Date;
}

export interface AdminAccountFilter {
  /** Teil von Spitzname oder E-Mail. */
  search?: string;
  /** Gast (ohne E-Mail) oder registriert. */
  status?: 'guest' | 'registered';
  role?: Role;
  minGames?: number;
  maxGames?: number;
  limit?: number;
  offset?: number;
}

/** Konten, neueste zuerst, filterbar (nur Admins). */
export async function adminListAccounts(
  deps: QuestionDeps,
  adminId: string,
  filter: AdminAccountFilter = {},
): Promise<{ accounts: AdminAccount[]; total: number }> {
  await requirePermission(deps, adminId, 'manage_users');
  const params: unknown[] = [];
  const param = (value: unknown) => `$${params.push(value)}`;
  const role = roleSql(await loadThresholds(deps.db), nowOf(deps), param);

  const where: string[] = ['true'];
  const search = filter.search?.trim();
  if (search) {
    const pattern = param(`%${search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
    where.push(`(nickname ILIKE ${pattern} ESCAPE '\\' OR email ILIKE ${pattern} ESCAPE '\\')`);
  }
  if (filter.status) where.push(`is_guest = ${param(filter.status === 'guest')}`);
  if (filter.role) where.push(`role = ${param(filter.role)}`);
  if (filter.minGames !== undefined) where.push(`games_played >= ${param(filter.minGames)}`);
  if (filter.maxGames !== undefined) where.push(`games_played <= ${param(filter.maxGames)}`);

  const base = `FROM (SELECT id, nickname, email::text AS email, is_guest, is_admin, is_reviewer, games_played, created_at, ${role} AS role
                        FROM accounts WHERE deleted_at IS NULL) a
               WHERE ${where.join(' AND ')}`;
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200);
  const offset = Math.max(filter.offset ?? 0, 0);
  const total = await deps.db.query<{ n: number }>(`SELECT count(*)::int AS n ${base}`, params);
  const { rows } = await deps.db.query<Record<string, any>>(
    `SELECT * ${base} ORDER BY created_at DESC, id LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
  return {
    total: total.rows[0]!.n,
    accounts: rows.map((r) => ({
      id: r.id,
      nickname: r.nickname,
      email: r.email ?? null,
      isGuest: r.is_guest,
      isAdmin: r.is_admin,
      isReviewer: r.is_reviewer,
      role: r.role,
      gamesPlayed: r.games_played,
      createdAt: new Date(r.created_at),
    })),
  };
}

export { getRoleInfo };
