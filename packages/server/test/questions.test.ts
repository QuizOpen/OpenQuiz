import { beforeEach, describe, expect, it } from 'vitest';
import {
  QuestionError,
  adminEditQuestion,
  adminListAccounts,
  adminListQuestions,
  adminResolveOwnCorrection,
  countReviewTasks,
  adminSetQuestionStatus,
  decideContribution,
  getReviewQueue,
  getRoleInfo,
  listMyContributions,
  proposeCorrection,
  releaseLockedQuestion,
  reportQuestion,
  setAdminFlag,
  setReviewerFlag,
  submitQuestion,
  type QuestionDeps,
} from '../src/questions';
import { createFriendGame, joinFriendGame, chooseCategory, type GameDeps } from '../src/games';
import { T0, createTestEnv, makeAccount, makeUser, playFriendGame, seedQuestions, type TestEnv } from './helpers';

const DAY = 86_400_000;
let env: TestEnv;
let deps: QuestionDeps;

beforeEach(async () => {
  env = await createTestEnv();
  deps = { db: env.deps.db, now: env.deps.now };
  await seedQuestions(deps.db, 8, ['geografie', 'geschichte', 'sport']);
});

const expectQErr = async (p: Promise<unknown>, code: string) =>
  expect(p).rejects.toMatchObject({ name: 'QuestionError', code });

const good = (n = 1) => ({
  text: `Wie heißt die Hauptstadt von Land Nummer ${n}?`,
  answers: ['Alpha', 'Beta', 'Gamma', 'Delta'],
  correctIndex: 2,
});

const statusOf = async (id: string) =>
  (await deps.db.query('SELECT status FROM questions WHERE id = $1', [id])).rows[0]!.status as string;

async function oneApprovedQuestion(): Promise<string> {
  return (await deps.db.query("SELECT id FROM questions WHERE status = 'approved' ORDER BY id LIMIT 1")).rows[0]!.id;
}

/** Spieler hat die Frage im Spiel gesehen. */
async function markSeen(accountId: string, questionId: string) {
  await deps.db.query('INSERT INTO seen_questions (account_id, question_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [accountId, questionId]);
}

describe('Rollen und Fortschritt', () => {
  it('berechnet die Rolle aus dem Konto', async () => {
    expect((await getRoleInfo(deps, await makeUser(deps.db, 'player'))).role).toBe('player');
    expect((await getRoleInfo(deps, await makeUser(deps.db, 'author'))).role).toBe('author');
    expect((await getRoleInfo(deps, await makeUser(deps.db, 'reviewer'))).role).toBe('reviewer');
    expect((await getRoleInfo(deps, await makeUser(deps.db, 'admin'))).role).toBe('admin');
    const guest = await makeAccount(deps.db, { guest: true });
    await deps.db.query('UPDATE accounts SET games_played = 99, created_at = $2 WHERE id = $1', [guest, new Date(0)]);
    expect((await getRoleInfo(deps, guest)).role).toBe('player');
  });

  it('lässt Admins Reviewer ernennen und die Ernennung zurücknehmen', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const player = await makeUser(deps.db, 'player');
    const listed = async (role: 'player' | 'reviewer') =>
      (await adminListAccounts(deps, admin, { role, limit: 200 })).accounts.find((a) => a.id === player);

    await setReviewerFlag(deps, admin, player, true);
    expect((await getRoleInfo(deps, player)).role).toBe('reviewer');
    expect(await listed('reviewer')).toMatchObject({ role: 'reviewer', isReviewer: true });
    await expect(getReviewQueue(deps, player)).resolves.toBeDefined();

    await setReviewerFlag(deps, admin, player, false);
    expect((await getRoleInfo(deps, player)).role).toBe('player');
    expect(await listed('player')).toMatchObject({ role: 'player', isReviewer: false });
    await expectQErr(getReviewQueue(deps, player), 'forbidden');
  });

  it('lässt nur Admins ernennen, und keine Gäste', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const player = await makeUser(deps.db, 'player');
    await expectQErr(setReviewerFlag(deps, reviewer, player, true), 'forbidden');
    const guest = await makeAccount(deps.db, { guest: true });
    await expectQErr(setReviewerFlag(deps, admin, guest, true), 'invalid_input');
    await expectQErr(setReviewerFlag(deps, admin, '00000000-0000-0000-0000-000000000000', true), 'not_found');
  });

  it('liest Schwellen aus den Einstellungen', async () => {
    const u = await makeUser(deps.db, 'player');
    await deps.db.query('UPDATE accounts SET games_played = 3 WHERE id = $1', [u]);
    expect((await getRoleInfo(deps, u)).role).toBe('player');
    await deps.db.query(`INSERT INTO settings (key, value) VALUES ('role_thresholds', '{"author": {"minGames": 3}}')`);
    expect((await getRoleInfo(deps, u)).role).toBe('author');
  });

  it('meldet den Fortschritt fürs Profil', async () => {
    const u = await makeUser(deps.db, 'reviewer');
    await deps.db.query('UPDATE accounts SET rejected_contributions = 5 WHERE id = $1', [u]);
    expect((await getRoleInfo(deps, u)).progress).toMatchObject({ gamesPlayed: 20, accountAgeDays: 30, acceptedContributions: 25, acceptanceRate: 0.83 });
  });
});

describe('Einreichen', () => {
  it('verlangt die Rolle Autor', async () => {
    const player = await makeUser(deps.db, 'player');
    await expectQErr(submitQuestion(deps, player, 'sport', good()), 'forbidden');
    const guest = await makeAccount(deps.db, { guest: true });
    await expectQErr(submitQuestion(deps, guest, 'sport', good()), 'forbidden');
  });

  it('legt Frage und Beitrag an, die Frage ist noch nicht im Spiel', async () => {
    const author = await makeUser(deps.db, 'author');
    const { questionId, contributionId } = await submitQuestion(deps, author, 'sport', good());
    expect(await statusOf(questionId)).toBe('pending');
    const mine = await listMyContributions(deps, author);
    expect(mine).toEqual([expect.objectContaining({ id: contributionId, kind: 'new_question', status: 'pending' })]);
  });

  it('speichert die Sprache der Frage', async () => {
    const author = await makeUser(deps.db, 'author');
    const de = await submitQuestion(deps, author, 'sport', good(1));
    const en = await submitQuestion(deps, author, 'sport', good(2), 'en');
    const lang = async (id: string) =>
      (await deps.db.query('SELECT language FROM questions WHERE id = $1', [id])).rows[0]!.language;
    expect(await lang(de.questionId)).toBe('de');
    expect(await lang(en.questionId)).toBe('en');
    await expectQErr(submitQuestion(deps, author, 'sport', good(3), 'xx'), 'invalid_input');
  });

  it('prüft den Inhalt', async () => {
    const author = await makeUser(deps.db, 'author');
    const bad = [
      { ...good(), text: 'Kurz?' },
      { ...good(), answers: ['A', 'B', 'C'] },
      { ...good(), answers: ['A', 'a', 'C', 'D'] },
      { ...good(), answers: ['A', 'B', 'C', ''] },
      { ...good(), correctIndex: 4 },
    ];
    for (const input of bad) await expectQErr(submitQuestion(deps, author, 'sport', input), 'invalid_input');
    await expectQErr(submitQuestion(deps, author, 'gibtsnicht', good()), 'invalid_input');
  });

  it('begrenzt offene Beiträge', async () => {
    const author = await makeUser(deps.db, 'author');
    const limited = { ...deps, maxPendingPerAuthor: 2 };
    await submitQuestion(limited, author, 'sport', good(1));
    await submitQuestion(limited, author, 'sport', good(2));
    await expectQErr(submitQuestion(limited, author, 'sport', good(3)), 'limit_reached');
  });
});

describe('Review', () => {
  it('zeigt Reviewern die Warteschlange ohne eigene Beiträge', async () => {
    const author = await makeUser(deps.db, 'author', 'Autor');
    const reviewer = await makeUser(deps.db, 'reviewer');
    await submitQuestion(deps, author, 'sport', good(1));
    await submitQuestion(deps, reviewer, 'sport', good(2));
    const queue = await getReviewQueue(deps, reviewer);
    expect(queue.contributions).toHaveLength(1);
    expect(queue.contributions[0]).toMatchObject({ kind: 'new_question', author: { nickname: 'Autor' }, current: null });
    expect(queue.contributions[0]!.proposed.text).toContain('Nummer 1');
    await expectQErr(getReviewQueue(deps, author), 'forbidden');
  });

  it('gibt eine neue Frage frei: sie kommt ins Spiel und zählt für den Autor', async () => {
    const author = await makeUser(deps.db, 'author');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const { contributionId, questionId } = await submitQuestion(deps, author, 'sport', good());
    await decideContribution(deps, reviewer, contributionId, 'accept', 'Passt');
    expect(await statusOf(questionId)).toBe('approved');
    const acc = await deps.db.query('SELECT accepted_contributions AS a FROM accounts WHERE id = $1', [author]);
    expect(acc.rows[0]!.a).toBe(1);
    expect((await listMyContributions(deps, author))[0]).toMatchObject({ status: 'accepted', reviewNote: 'Passt' });
    // Doppelte Entscheidung verhindern.
    await expectQErr(decideContribution(deps, reviewer, contributionId, 'reject'), 'invalid_state');
  });

  it('lehnt ab: Frage wird entfernt, die Ablehnung zählt', async () => {
    const author = await makeUser(deps.db, 'author');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const { contributionId, questionId } = await submitQuestion(deps, author, 'sport', good());
    await decideContribution(deps, reviewer, contributionId, 'reject', 'Doppelt');
    expect(await statusOf(questionId)).toBe('removed');
    const acc = await deps.db.query('SELECT rejected_contributions AS r FROM accounts WHERE id = $1', [author]);
    expect(acc.rows[0]!.r).toBe(1);
  });

  it('verbietet das Freigeben eigener und fremder Rechte', async () => {
    const reviewer = await makeUser(deps.db, 'reviewer');
    const author = await makeUser(deps.db, 'author');
    const mine = await submitQuestion(deps, reviewer, 'sport', good());
    await expectQErr(decideContribution(deps, reviewer, mine.contributionId, 'accept'), 'forbidden');
    const theirs = await submitQuestion(deps, author, 'sport', good(2));
    await expectQErr(decideContribution(deps, author, theirs.contributionId, 'accept'), 'forbidden');
    const admin = await makeUser(deps.db, 'admin');
    const adminOwn = await submitQuestion(deps, admin, 'sport', good(3));
    await expectQErr(decideContribution(deps, admin, adminOwn.contributionId, 'accept'), 'forbidden');
    await decideContribution(deps, admin, theirs.contributionId, 'accept'); // fremde darf ein Admin
  });

  it('übernimmt eine Korrektur als neue Version und behält den Verlauf', async () => {
    const author = await makeUser(deps.db, 'author');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const qid = await oneApprovedQuestion();
    const { contributionId } = await proposeCorrection(deps, author, qid, { ...good(), correctIndex: 1 });

    const queue = await getReviewQueue(deps, reviewer);
    const item = queue.contributions.find((c) => c.id === contributionId)!;
    expect(item.kind).toBe('correction');
    expect(item.current?.text).toContain('Frage '); // alte Fassung zum Vergleichen
    expect(item.proposed.correctIndex).toBe(1);

    // Bis zur Freigabe gilt die alte Fassung weiter.
    const before = await deps.db.query('SELECT current_version FROM questions WHERE id = $1', [qid]);
    expect(before.rows[0]!.current_version).toBe(1);
    await decideContribution(deps, reviewer, contributionId, 'accept');
    const after = await deps.db.query('SELECT current_version FROM questions WHERE id = $1', [qid]);
    expect(after.rows[0]!.current_version).toBe(2);
    expect((await deps.db.query('SELECT count(*)::int AS n FROM question_versions WHERE question_id = $1', [qid])).rows[0]!.n).toBe(2);
  });

  it('ersetzt konkurrierende Korrekturen, ohne die Autoren zu belasten', async () => {
    const a1 = await makeUser(deps.db, 'author');
    const a2 = await makeUser(deps.db, 'author');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const qid = await oneApprovedQuestion();
    const c1 = await proposeCorrection(deps, a1, qid, { ...good(1) });
    const c2 = await proposeCorrection(deps, a2, qid, { ...good(2) });
    await decideContribution(deps, reviewer, c1.contributionId, 'accept');
    const second = await deps.db.query('SELECT status, review_note FROM contributions WHERE id = $1', [c2.contributionId]);
    expect(second.rows[0]).toMatchObject({ status: 'rejected', review_note: expect.stringContaining('ersetzt') });
    expect((await listMyContributions(deps, a2, 'en'))[0]!.reviewNote).toBe('Replaced by a newer version');
    const acc = await deps.db.query('SELECT rejected_contributions AS r FROM accounts WHERE id = $1', [a2]);
    expect(acc.rows[0]!.r).toBe(0);
  });

  it('verwirft offene Korrekturen, wenn ein Admin die Frage bearbeitet', async () => {
    const author = await makeUser(deps.db, 'author');
    const admin = await makeUser(deps.db, 'admin');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const qid = await oneApprovedQuestion();
    const old = await proposeCorrection(deps, author, qid, good(1));
    const own = await proposeCorrection(deps, admin, qid, good(2));
    await adminEditQuestion(deps, admin, qid, good(3));
    for (const id of [old.contributionId, own.contributionId]) {
      await expectQErr(decideContribution(deps, reviewer, id, 'accept'), 'invalid_state');
    }
    const acc = await deps.db.query('SELECT rejected_contributions AS r FROM accounts WHERE id = $1', [author]);
    expect(acc.rows[0]!.r).toBe(0);
  });

  it('verhindert wirkungslose und doppelte Korrekturen', async () => {
    const author = await makeUser(deps.db, 'author');
    const qid = await oneApprovedQuestion();
    const current = await deps.db.query('SELECT text, answers, correct_index FROM question_versions WHERE question_id = $1', [qid]);
    const same = { text: current.rows[0]!.text, answers: current.rows[0]!.answers, correctIndex: current.rows[0]!.correct_index };
    await expectQErr(proposeCorrection(deps, author, qid, same), 'invalid_input');
    await proposeCorrection(deps, author, qid, good(1));
    await expectQErr(proposeCorrection(deps, author, qid, good(2)), 'invalid_state');
    const pendingQ = (await submitQuestion(deps, author, 'sport', good(9))).questionId;
    await expectQErr(proposeCorrection(deps, author, pendingQ, good(3)), 'not_found');
  });

  it('schaltet Autoren nach genug angenommenen Beiträgen zum Reviewer frei', async () => {
    const author = await makeUser(deps.db, 'author');
    const reviewer = await makeUser(deps.db, 'reviewer');
    await deps.db.query('UPDATE accounts SET accepted_contributions = 19 WHERE id = $1', [author]);
    expect((await getRoleInfo(deps, author)).role).toBe('author');
    const { contributionId } = await submitQuestion(deps, author, 'sport', good());
    await decideContribution(deps, reviewer, contributionId, 'accept');
    expect((await getRoleInfo(deps, author)).role).toBe('reviewer');
  });
});

describe('Meldungen und Sperre', () => {
  async function reporters(n: number, kind: 'registered' | 'guest', qid: string) {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const id = kind === 'registered' ? await makeUser(deps.db, 'player') : await makeAccount(deps.db, { guest: true });
      if (kind === 'guest') await deps.db.query('UPDATE accounts SET games_played = 6 WHERE id = $1', [id]);
      await markSeen(id, qid);
      ids.push(id);
    }
    return ids;
  }

  it('verlangt, dass der Melder die Frage gesehen hat', async () => {
    const qid = await oneApprovedQuestion();
    const p = await makeUser(deps.db, 'player');
    await expectQErr(reportQuestion(deps, p, qid, 'unclear'), 'not_seen');
    await markSeen(p, qid);
    expect(await reportQuestion(deps, p, qid, 'unclear')).toEqual({ locked: false });
    await expectQErr(reportQuestion(deps, p, qid, 'bogus' as never), 'invalid_input');
  });

  it('sperrt bei zwei gesicherten Konten (Gewicht 4) und nimmt die Frage aus dem Pool', async () => {
    const qid = await oneApprovedQuestion();
    const [a, b] = await reporters(2, 'registered', qid);
    expect((await reportQuestion(deps, a!, qid, 'wrong_answer')).locked).toBe(false);
    expect((await reportQuestion(deps, b!, qid, 'wrong_answer')).locked).toBe(true);
    expect(await statusOf(qid)).toBe('locked');
  });

  it('sperrt bei vier Gästen mit genug Partien, aber nicht bei Gästen ohne Erfahrung oder doppelten Meldungen', async () => {
    const qid = await oneApprovedQuestion();
    const rookies: string[] = [];
    for (let i = 0; i < 6; i++) {
      const id = await makeAccount(deps.db, { guest: true });
      await markSeen(id, qid);
      rookies.push(id);
    }
    for (const id of rookies) await reportQuestion(deps, id, qid, 'wrong_answer');
    expect(await statusOf(qid)).toBe('approved'); // Gewicht 0

    const guests = await reporters(4, 'guest', qid);
    await reportQuestion(deps, guests[0]!, qid, 'wrong_answer');
    await reportQuestion(deps, guests[0]!, qid, 'outdated'); // zählt nicht doppelt
    await reportQuestion(deps, guests[1]!, qid, 'wrong_answer');
    await reportQuestion(deps, guests[2]!, qid, 'wrong_answer');
    expect(await statusOf(qid)).toBe('approved');
    await reportQuestion(deps, guests[3]!, qid, 'wrong_answer');
    expect(await statusOf(qid)).toBe('locked');
  });

  it('sperrt nicht, wenn die Kategorie dadurch aus dem Spiel fiele', async () => {
    const rows = await deps.db.query<{ id: string }>("SELECT id FROM questions WHERE status = 'approved' AND category_id = 'sport' ORDER BY id");
    const lockByTwo = async (qid: string) => {
      const [a, b] = await reporters(2, 'registered', qid);
      await reportQuestion(deps, a!, qid, 'wrong_answer');
      return (await reportQuestion(deps, b!, qid, 'wrong_answer')).locked;
    };

    // 8 freigegebene Fragen: zwei dürfen weg, die sechs letzten bleiben spielbar.
    expect(await lockByTwo(rows.rows[0]!.id)).toBe(true);
    expect(await lockByTwo(rows.rows[1]!.id)).toBe(true);
    expect(await lockByTwo(rows.rows[2]!.id)).toBe(false);
    expect(await statusOf(rows.rows[2]!.id)).toBe('approved');

    // Die Meldungen liegen trotzdem zur Prüfung vor.
    const reviewer = await makeUser(deps.db, 'reviewer');
    const { reportedQuestions } = await getReviewQueue(deps, reviewer);
    expect(reportedQuestions.find((q) => q.questionId === rows.rows[2]!.id)).toMatchObject({ locked: false, weight: 4 });
  });

  it('begrenzt, wie viele Fragen ein Konto am Tag meldet', async () => {
    const rows = await deps.db.query<{ id: string }>("SELECT id FROM questions WHERE status = 'approved' ORDER BY id LIMIT 11");
    const ids = rows.rows.map((r) => r.id);
    const p = await makeUser(deps.db, 'player');
    for (const qid of ids) await markSeen(p, qid);

    for (const qid of ids.slice(0, 10)) await reportQuestion(deps, p, qid, 'unclear');
    await expectQErr(reportQuestion(deps, p, ids[10]!, 'unclear'), 'limit_reached');
    // Dieselbe Frage noch einmal zählt nicht.
    await expect(reportQuestion(deps, p, ids[0]!, 'unclear')).resolves.toEqual({ locked: false });

    env.clock.advance(DAY + 1);
    await expect(reportQuestion(deps, p, ids[10]!, 'unclear')).resolves.toEqual({ locked: false });
  });

  it('gesperrte Fragen erscheinen im Review mit Meldegründen, nicht aber im Spiel', async () => {
    const qid = await oneApprovedQuestion();
    const [a, b] = await reporters(2, 'registered', qid);
    await reportQuestion(deps, a!, qid, 'wrong_answer');
    await reportQuestion(deps, b!, qid, 'outdated');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const { reportedQuestions } = await getReviewQueue(deps, reviewer);
    expect(reportedQuestions).toHaveLength(1);
    expect(reportedQuestions[0]).toMatchObject({ questionId: qid, weight: 4, locked: true, reportCount: 2 });
    expect(reportedQuestions[0]!.reports).toHaveLength(2);

    // Im Pool für neue Partien ist sie nicht mehr: alle anderen Kategorien-Fragen bleiben.
    const pool = await deps.db.query("SELECT count(*)::int AS n FROM questions WHERE status = 'approved'");
    expect(pool.rows[0]!.n).toBe(23);
  });

  // Fehler: Meldungen unterhalb der Sperrschwelle (eine Meldung, Gäste) waren für Reviewer unsichtbar.
  it('zeigt auch einzelne Meldungen unterhalb der Sperrschwelle im Review', async () => {
    const qid = await oneApprovedQuestion();
    const [a] = await reporters(1, 'registered', qid);
    expect((await reportQuestion(deps, a!, qid, 'wrong_answer')).locked).toBe(false);
    const reviewer = await makeUser(deps.db, 'reviewer');
    const { reportedQuestions } = await getReviewQueue(deps, reviewer);
    expect(reportedQuestions).toEqual([
      expect.objectContaining({ questionId: qid, locked: false, weight: 2, reportCount: 1, reports: [{ reason: 'wrong_answer', count: 1 }] }),
    ]);
    // Die Frage bleibt im Spiel, solange die Schwelle nicht erreicht ist.
    expect(await statusOf(qid)).toBe('approved');
  });

  it('nennt nur Admins, wer gemeldet hat', async () => {
    const qid = await oneApprovedQuestion();
    const [a] = await reporters(1, 'registered', qid);
    const [guest] = await reporters(1, 'guest', qid);
    await deps.db.query("UPDATE accounts SET nickname = 'Anna' WHERE id = $1", [a]);
    await deps.db.query("UPDATE accounts SET nickname = 'Gast7', games_played = 1 WHERE id = $1", [guest]);
    await reportQuestion(deps, a!, qid, 'outdated');
    env.clock.advance(1000);
    await reportQuestion(deps, guest!, qid, 'wrong_answer');

    const admin = await makeUser(deps.db, 'admin');
    const [forAdmin] = (await getReviewQueue(deps, admin)).reportedQuestions;
    expect(forAdmin!.reporters).toEqual([
      expect.objectContaining({ nickname: 'Anna', isGuest: false, reason: 'outdated', weight: 2 }),
      expect.objectContaining({ nickname: 'Gast7', isGuest: true, gamesPlayed: 1, reason: 'wrong_answer', weight: 0 }),
    ]);

    const reviewer = await makeUser(deps.db, 'reviewer');
    const [forReviewer] = (await getReviewQueue(deps, reviewer)).reportedQuestions;
    expect(forReviewer!.reporters).toBeNull();
    expect(JSON.stringify(forReviewer)).not.toContain('Anna');
  });

  it('zeigt Kommentare allen Prüfern, ohne Namen', async () => {
    const qid = await oneApprovedQuestion();
    const [a, b, c] = await reporters(3, 'guest', qid);
    await reportQuestion(deps, a!, qid, 'wrong_answer', '  Richtig ist B.  ');
    env.clock.advance(1000);
    await reportQuestion(deps, b!, qid, 'outdated', '   ');
    env.clock.advance(1000);
    await reportQuestion(deps, c!, qid, 'unclear', 'x'.repeat(600));

    const reviewer = await makeUser(deps.db, 'reviewer');
    const comments = async () => (await getReviewQueue(deps, reviewer)).reportedQuestions[0]!.comments;
    expect(await comments()).toEqual([
      { reason: 'wrong_answer', text: 'Richtig ist B.' },
      { reason: 'unclear', text: 'x'.repeat(500) },
    ]);

    // Nochmal melden zählt nicht neu: ohne Kommentar bleibt der alte, ein neuer ersetzt ihn.
    await reportQuestion(deps, a!, qid, 'outdated');
    expect((await comments())[0]).toEqual({ reason: 'wrong_answer', text: 'Richtig ist B.' });
    await reportQuestion(deps, a!, qid, 'outdated', 'Richtig ist C.');
    expect((await comments())[0]).toEqual({ reason: 'wrong_answer', text: 'Richtig ist C.' });
    expect((await getReviewQueue(deps, reviewer)).reportedQuestions[0]!.reportCount).toBe(3);

    const admin = await makeUser(deps.db, 'admin');
    const [forAdmin] = (await getReviewQueue(deps, admin)).reportedQuestions;
    expect(forAdmin!.reporters!.map((r) => r.comment)).toEqual(['Richtig ist C.', null, 'x'.repeat(500)]);
  });

  it('zeigt die eigene Korrektur im Review und in der Administration; der Admin übernimmt sie ohne XP', async () => {
    const qid = await oneApprovedQuestion();
    const [a] = await reporters(1, 'registered', qid);
    await reportQuestion(deps, a!, qid, 'wrong_answer');
    const admin = await makeUser(deps.db, 'admin');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const { contributionId } = await proposeCorrection(deps, admin, qid, { ...good(), correctIndex: 1 });

    // Der Autor sieht sie nur bei seinen Beiträgen, andere bekommen sie zur Freigabe.
    const forAdmin = await getReviewQueue(deps, admin);
    expect(forAdmin.contributions).toEqual([]);
    expect(forAdmin.own).toEqual([expect.objectContaining({ id: contributionId, kind: 'correction' })]);
    expect((await getReviewQueue(deps, reviewer)).own).toEqual([]);
    expect(await countReviewTasks(deps, admin)).toEqual({ count: 1 });
    expect(await countReviewTasks(deps, reviewer)).toEqual({ count: 2 });

    const listed = async () => (await adminListQuestions(deps, admin, { only: 'correction' })).questions;
    expect(await listed()).toEqual([
      expect.objectContaining({ id: qid, status: 'approved', corrections: [expect.objectContaining({ id: contributionId, own: true })] }),
    ]);

    await expectQErr(adminResolveOwnCorrection(deps, reviewer, contributionId, 'apply'), 'forbidden');
    const xp = async () => (await deps.db.query<{ xp: number }>('SELECT xp FROM accounts WHERE id = $1', [admin])).rows[0]!.xp;
    const before = await xp();
    await adminResolveOwnCorrection(deps, admin, contributionId, 'apply');
    expect(await xp()).toBe(before);
    expect(await listed()).toEqual([]);
    const row = await deps.db.query('SELECT status, reviewer_id FROM contributions WHERE id = $1', [contributionId]);
    expect(row.rows[0]).toEqual({ status: 'accepted', reviewer_id: null });
    expect((await adminListQuestions(deps, admin, { only: 'reported' })).total).toBe(0);
    const q = (await adminListQuestions(deps, admin, { limit: 200 })).questions.find((x) => x.id === qid);
    expect(q!.content.correctIndex).toBe(1);
    await expectQErr(adminResolveOwnCorrection(deps, admin, contributionId, 'withdraw'), 'invalid_state');
  });

  it('lässt einen Admin die eigene Korrektur zurückziehen, aber keine fremde entscheiden', async () => {
    const qid = await oneApprovedQuestion();
    const admin = await makeUser(deps.db, 'admin');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const foreign = await proposeCorrection(deps, reviewer, qid, { ...good(), correctIndex: 1 });
    await expectQErr(adminResolveOwnCorrection(deps, admin, foreign.contributionId, 'apply'), 'forbidden');
    const mine = await proposeCorrection(deps, admin, qid, { ...good(), correctIndex: 2 });
    await adminResolveOwnCorrection(deps, admin, mine.contributionId, 'withdraw');
    const row = await deps.db.query('SELECT status FROM contributions WHERE id = $1', [mine.contributionId]);
    expect(row.rows[0]).toEqual({ status: 'withdrawn' });
  });

  it('filtert gemeldete Fragen und lässt verworfene Meldungen weg', async () => {
    const qid = await oneApprovedQuestion();
    const [a] = await reporters(1, 'registered', qid);
    const admin = await makeUser(deps.db, 'admin');
    const reported = () => adminListQuestions(deps, admin, { only: 'reported' });
    expect((await reported()).total).toBe(0);
    await reportQuestion(deps, a!, qid, 'unclear');
    expect((await reported()).questions.map((q) => q.id)).toEqual([qid]);
    env.clock.advance(1000);
    await releaseLockedQuestion(deps, admin, qid);
    expect((await reported()).total).toBe(0);
    expect(await countReviewTasks(deps, admin)).toEqual({ count: 0 });
  });

  it('zeigt bei gemeldeten Fragen offene Korrekturen: andere zur Freigabe, eigene als Hinweis', async () => {
    const qid = await oneApprovedQuestion();
    const [a, b] = await reporters(2, 'registered', qid);
    await reportQuestion(deps, a!, qid, 'wrong_answer');
    await reportQuestion(deps, b!, qid, 'wrong_answer');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const other = await makeUser(deps.db, 'reviewer');
    const first = () => getReviewQueue(deps, reviewer).then((q) => q.reportedQuestions[0]!);
    expect(await first()).toMatchObject({ pendingCorrections: 0, ownCorrectionPending: false });

    // Der Reviewer korrigiert selbst: Die Karte zeigt es als eigene Korrektur, freigeben muss ein anderer.
    const { contributionId } = await proposeCorrection(deps, reviewer, qid, { ...good(), correctIndex: 1 });
    expect(await first()).toMatchObject({ pendingCorrections: 0, ownCorrectionPending: true });
    await expectQErr(decideContribution(deps, reviewer, contributionId, 'accept'), 'forbidden');
    await expect(getReviewQueue(deps, other).then((q) => q.reportedQuestions[0])).resolves.toMatchObject({
      pendingCorrections: 1,
      ownCorrectionPending: false,
    });

    // Mit der Freigabe geht die gesperrte Frage wieder ins Spiel und verschwindet aus der Liste.
    await decideContribution(deps, other, contributionId, 'accept');
    expect(await statusOf(qid)).toBe('approved');
    expect((await getReviewQueue(deps, reviewer)).reportedQuestions).toEqual([]);
  });

  it('zeigt Meldungen von Gästen ohne Gewicht, sortiert nach Dringlichkeit', async () => {
    const lockedQ = await oneApprovedQuestion();
    const [r1, r2] = await reporters(2, 'registered', lockedQ);
    await reportQuestion(deps, r1!, lockedQ, 'wrong_answer');
    await reportQuestion(deps, r2!, lockedQ, 'wrong_answer');

    const guestQ = (await deps.db.query("SELECT id FROM questions WHERE status = 'approved' AND id <> $1 LIMIT 1", [lockedQ])).rows[0]!.id as string;
    const rookie = await makeAccount(deps.db, { guest: true });
    await markSeen(rookie, guestQ);
    await reportQuestion(deps, rookie, guestQ, 'unclear');

    const admin = await makeUser(deps.db, 'admin');
    const { reportedQuestions } = await getReviewQueue(deps, admin);
    expect(reportedQuestions.map((q) => [q.questionId, q.locked, q.weight])).toEqual([
      [lockedQ, true, 4],
      [guestQ, false, 0],
    ]);
  });

  it('verwirft Meldungen einer nicht gesperrten Frage, ohne Schutzfrist', async () => {
    const qid = await oneApprovedQuestion();
    const [a, b, c] = await reporters(3, 'registered', qid);
    await reportQuestion(deps, a!, qid, 'unclear');
    const reviewer = await makeUser(deps.db, 'reviewer');
    await releaseLockedQuestion(deps, reviewer, qid);
    expect((await getReviewQueue(deps, reviewer)).reportedQuestions).toEqual([]);
    expect(await statusOf(qid)).toBe('approved');
    // Ohne Schutzfrist: neue Meldungen können die Frage weiterhin sperren.
    env.clock.advance(60_000);
    await reportQuestion(deps, b!, qid, 'unclear');
    await reportQuestion(deps, c!, qid, 'unclear');
    expect(await statusOf(qid)).toBe('locked');
  });

  it('lässt nur Reviewer und Admins Meldungen sehen', async () => {
    const author = await makeUser(deps.db, 'author');
    await expectQErr(getReviewQueue(deps, author), 'forbidden');
  });

  it('hebt die Sperre auf, setzt Meldungen zurück und schützt 30 Tage', async () => {
    const qid = await oneApprovedQuestion();
    const [a, b, c] = await reporters(3, 'registered', qid);
    await reportQuestion(deps, a!, qid, 'unclear');
    await reportQuestion(deps, b!, qid, 'unclear');
    const reviewer = await makeUser(deps.db, 'reviewer');
    await releaseLockedQuestion(deps, reviewer, qid);
    expect(await statusOf(qid)).toBe('approved');
    await expectQErr(releaseLockedQuestion(deps, reviewer, qid), 'invalid_state');

    // Während der Schutzfrist bleibt die Frage trotz neuer Meldungen offen.
    expect((await reportQuestion(deps, c!, qid, 'unclear')).locked).toBe(false);
    const extra = await reporters(3, 'registered', qid);
    for (const id of extra) await reportQuestion(deps, id, qid, 'unclear');
    expect(await statusOf(qid)).toBe('approved');

    // Nach 31 Tagen zählen nur Meldungen seit der Freigabe, und das reicht dann für eine neue Sperre.
    env.clock.advance(31 * DAY);
    const again = await reporters(2, 'registered', qid);
    await reportQuestion(deps, again[0]!, qid, 'unclear');
    expect((await reportQuestion(deps, again[1]!, qid, 'unclear')).locked).toBe(true);
  });

  it('zählt eine erneute Meldung nach der Freigabe wieder', async () => {
    const qid = await oneApprovedQuestion();
    const [a, b] = await reporters(2, 'registered', qid);
    await reportQuestion(deps, a!, qid, 'unclear');
    await reportQuestion(deps, b!, qid, 'unclear');
    await releaseLockedQuestion(deps, await makeUser(deps.db, 'reviewer'), qid);
    env.clock.advance(31 * DAY);
    await reportQuestion(deps, a!, qid, 'wrong_answer');
    expect((await reportQuestion(deps, b!, qid, 'wrong_answer')).locked).toBe(true);
  });

  it('gibt eine gesperrte Frage frei, wenn eine Korrektur angenommen wird', async () => {
    const qid = await oneApprovedQuestion();
    const [a, b] = await reporters(2, 'registered', qid);
    await reportQuestion(deps, a!, qid, 'wrong_answer');
    await reportQuestion(deps, b!, qid, 'wrong_answer');
    const author = await makeUser(deps.db, 'author');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const { contributionId } = await proposeCorrection(deps, author, qid, good());
    await decideContribution(deps, reviewer, contributionId, 'accept');
    expect(await statusOf(qid)).toBe('approved');
    const q = await deps.db.query('SELECT protected_until FROM questions WHERE id = $1', [qid]);
    expect(q.rows[0]!.protected_until).not.toBeNull();
  });

  it.each([
    ['eine angenommene Korrektur', async (qid: string) => {
      const author = await makeUser(deps.db, 'author');
      const reviewer = await makeUser(deps.db, 'reviewer');
      const { contributionId } = await proposeCorrection(deps, author, qid, good());
      await decideContribution(deps, reviewer, contributionId, 'accept');
    }],
    ['eine direkte Bearbeitung durch den Admin', async (qid: string) => {
      await adminEditQuestion(deps, await makeUser(deps.db, 'admin'), qid, good());
    }],
  ])('erledigt die Meldungen einer noch spielbaren Frage durch %s', async (_name, correct) => {
    const qid = await oneApprovedQuestion();
    const [a] = await reporters(1, 'registered', qid);
    await reportQuestion(deps, a!, qid, 'wrong_answer');
    env.clock.advance(1000);
    await correct(qid);

    const reviewer = await makeUser(deps.db, 'reviewer');
    expect((await getReviewQueue(deps, reviewer)).reportedQuestions).toEqual([]);
    expect(await statusOf(qid)).toBe('approved');
    // Nur eine aufgehobene Sperre bringt eine Schutzfrist.
    const q = await deps.db.query('SELECT protected_until FROM questions WHERE id = $1', [qid]);
    expect(q.rows[0]!.protected_until).toBeNull();
  });

  it('meldet nur freigegebene Fragen', async () => {
    const author = await makeUser(deps.db, 'author');
    const { questionId } = await submitQuestion(deps, author, 'sport', good());
    const p = await makeUser(deps.db, 'player');
    await markSeen(p, questionId);
    await expectQErr(reportQuestion(deps, p, questionId, 'unclear'), 'not_found');
  });
});

describe('Review-Warteschlange mit vielen Einträgen', () => {
  /** Je `n` gesperrte Fragen und offene Beiträge dazu, alle gleich alt und gleich schwer: Nur die id entscheidet. */
  async function fill(n: number) {
    await seedQuestions(deps.db, n, ['musik']);
    await deps.db.query("UPDATE questions SET status = 'locked' WHERE category_id = 'musik'");
    await deps.db.query(
      `INSERT INTO contributions (kind, question_id, version, author_id, created_at)
       SELECT 'new_question', id, 1, $1, $2 FROM questions WHERE category_id = 'musik'`,
      [await makeUser(deps.db, 'author'), new Date(T0)],
    );
    return getReviewQueue(deps, await makeUser(deps.db, 'reviewer'));
  }

  const firstHundred = async (sql: string) => (await deps.db.query<{ id: string }>(`${sql} LIMIT 100`)).rows.map((r) => r.id);

  it('zeigt bei 100 Einträgen alles', async () => {
    const queue = await fill(100);
    expect(queue.contributions).toHaveLength(100);
    expect(queue.reportedQuestions).toHaveLength(100);
    expect(queue.truncated).toBe(false);
  });

  it('sagt ab 101 Einträgen, dass mehr vorliegt, und wählt eindeutig aus', async () => {
    const queue = await fill(101);
    expect(queue.truncated).toBe(true);
    expect(queue.contributions.map((c) => c.questionId)).toEqual(
      await firstHundred('SELECT question_id AS id FROM contributions ORDER BY created_at, contributions.id'),
    );
    expect(queue.reportedQuestions.map((q) => q.questionId)).toEqual(
      await firstHundred("SELECT id FROM questions WHERE category_id = 'musik' ORDER BY id"),
    );
  });
});

describe('Administration', () => {
  it('ist Admins vorbehalten', async () => {
    const reviewer = await makeUser(deps.db, 'reviewer');
    await expectQErr(adminListQuestions(deps, reviewer), 'forbidden');
    await expectQErr(adminSetQuestionStatus(deps, reviewer, await oneApprovedQuestion(), 'removed'), 'forbidden');
  });

  it('listet, filtert und durchsucht Fragen', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const all = await adminListQuestions(deps, admin, { limit: 5 });
    expect(all.total).toBe(24);
    expect(all.questions).toHaveLength(5);
    const sport = await adminListQuestions(deps, admin, { categoryId: 'sport' });
    expect(sport.total).toBe(8);
    const search = await adminListQuestions(deps, admin, { search: 'Frage sport 3' });
    expect(search.total).toBe(1);
    expect((await adminListQuestions(deps, admin, { status: 'removed' })).total).toBe(0);
    // Sonderzeichen in der Suche werden nicht als Muster gedeutet.
    expect((await adminListQuestions(deps, admin, { search: '%' })).total).toBe(0);
  });

  it('findet Fragen auch über ihre Antworten', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const qid = await oneApprovedQuestion();
    await adminEditQuestion(deps, admin, qid, { ...good(), answers: ['Reykjavík', 'Oslo', '50 % Anteil', 'Bern'] });
    const found = async (search: string) => (await adminListQuestions(deps, admin, { search })).questions.map((q) => q.id);

    // Richtige wie falsche Antworten, auch Teile davon und ohne Rücksicht auf Groß-/Kleinschreibung.
    expect(await found('50 % ant')).toEqual([qid]);
    expect(await found('reykja')).toEqual([qid]);
    expect(await found('BERN')).toEqual([qid]);
    // Auch in den Antworten sind Sonderzeichen keine Muster.
    expect(await found('O_lo')).toEqual([]);
    // Die Suche verträgt sich mit den anderen Filtern.
    expect((await adminListQuestions(deps, admin, { search: 'oslo', status: 'removed' })).total).toBe(0);
  });

  it('filtert nach Sprache und sortiert nach gespielten Runden', async () => {
    // Eine Partie braucht alle Kategorien.
    await seedQuestions(deps.db);
    await seedQuestions(deps.db, 2, ['sport'], 'en');
    const admin = await makeUser(deps.db, 'admin');
    const total = (await adminListQuestions(deps, admin)).total;
    expect((await adminListQuestions(deps, admin, { language: 'en' })).total).toBe(2);
    expect((await adminListQuestions(deps, admin, { language: 'de' })).total).toBe(total - 2);

    // Eine Partie: jede gespielte Frage wird von beiden beantwortet und zählt trotzdem nur als eine Runde.
    const a = await makeUser(deps.db);
    const b = await makeUser(deps.db);
    await playFriendGame(env.services.games, a, b, [true, false]);
    const answered = (await deps.db.query('SELECT count(DISTINCT question_id)::int AS n FROM answer_log')).rows[0]!.n as number;
    expect(answered).toBeGreaterThan(0);

    const most = await adminListQuestions(deps, admin, { sort: 'plays_desc', limit: 200 });
    expect(most.questions.map((q) => q.plays)).toEqual([...Array(answered).fill(1), ...Array(total - answered).fill(0)]);
    const least = await adminListQuestions(deps, admin, { sort: 'plays_asc', limit: 200 });
    expect(least.questions.map((q) => q.plays)).toEqual([...Array(total - answered).fill(0), ...Array(answered).fill(1)]);
  });

  it('sortiert nach Meldungen und Alter', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const reported = await oneApprovedQuestion();
    const reporter = await makeUser(deps.db);
    await markSeen(reporter, reported);
    await reportQuestion(deps, reporter, reported, 'unclear');
    expect((await adminListQuestions(deps, admin, { sort: 'reports' })).questions[0]!.id).toBe(reported);

    await deps.db.query('UPDATE questions SET created_at = $2 WHERE id = $1', [reported, new Date(T0.getTime() - 365 * DAY)]);
    expect((await adminListQuestions(deps, admin, { sort: 'oldest' })).questions[0]!.id).toBe(reported);
    expect((await adminListQuestions(deps, admin, { sort: 'newest', limit: 200 })).questions.at(-1)!.id).toBe(reported);
  });

  it('filtert Konten nach Status, Rolle und Zahl der Partien', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const reviewer = await makeUser(deps.db, 'reviewer');
    const author = await makeUser(deps.db, 'author');
    const player = await makeUser(deps.db, 'player', 'Neuling');
    const guest = await makeAccount(deps.db, { guest: true });
    const ids = async (filter: Parameters<typeof adminListAccounts>[2]) =>
      (await adminListAccounts(deps, admin, filter)).accounts.map((a) => a.id).sort();

    expect(await ids({})).toEqual([admin, reviewer, author, player, guest].sort());
    expect(await ids({ status: 'guest' })).toEqual([guest]);
    expect(await ids({ status: 'registered' })).toEqual([admin, reviewer, author, player].sort());
    expect(await ids({ role: 'admin' })).toEqual([admin]);
    expect(await ids({ role: 'reviewer' })).toEqual([reviewer]);
    expect(await ids({ role: 'author' })).toEqual([author]);
    expect(await ids({ role: 'player' })).toEqual([player, guest].sort());
    expect(await ids({ minGames: 3 })).toEqual([admin, reviewer, author].sort());
    expect(await ids({ maxGames: 2 })).toEqual([player, guest].sort());
    expect(await ids({ minGames: 2, maxGames: 2 })).toEqual([player]);
    expect(await ids({ search: 'neul', status: 'registered' })).toEqual([player]);
    expect(await ids({ search: '%' })).toEqual([]);

    const page = await adminListAccounts(deps, admin, { limit: 2, offset: 4 });
    expect(page.total).toBe(5);
    expect(page.accounts).toHaveLength(1);
    await expectQErr(adminListAccounts(deps, reviewer), 'forbidden');
  });

  it('ordnet Konten beim Filtern genau so einer Rolle zu wie computeRole, auch an den Schwellen', async () => {
    const admin = await makeUser(deps.db, 'admin');
    // Standardschwellen: Autor ab 15 Partien und 7 Tagen, Reviewer ab 20 Annahmen mit 80 %.
    for (const games of [14, 15])
      for (const days of [6.9, 7])
        for (const accepted of [0, 19, 20])
          for (const rejected of [0, 5, 6]) {
            const id = await makeAccount(deps.db);
            await deps.db.query(
              'UPDATE accounts SET games_played = $2, created_at = $3, accepted_contributions = $4, rejected_contributions = $5 WHERE id = $1',
              [id, games, new Date(env.clock.now.getTime() - days * DAY), accepted, rejected],
            );
          }

    const { accounts } = await adminListAccounts(deps, admin, { limit: 200 });
    for (const a of accounts) {
      expect(a.role, a.nickname).toBe((await getRoleInfo(deps, a.id)).role);
    }
    expect(new Set(accounts.map((a) => a.role))).toEqual(new Set(['player', 'author', 'reviewer', 'admin']));
  });

  it('entfernt Fragen (mit Verlauf) und stellt sie wieder her', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const qid = await oneApprovedQuestion();
    await adminSetQuestionStatus(deps, admin, qid, 'removed');
    expect(await statusOf(qid)).toBe('removed');
    expect((await adminListQuestions(deps, admin, { status: 'removed' })).total).toBe(1);
    expect((await deps.db.query('SELECT count(*)::int AS n FROM question_versions WHERE question_id = $1', [qid])).rows[0]!.n).toBe(1);
    await adminSetQuestionStatus(deps, admin, qid, 'approved');
    expect(await statusOf(qid)).toBe('approved');
    await expectQErr(adminSetQuestionStatus(deps, admin, '00000000-0000-0000-0000-000000000000', 'removed'), 'not_found');
  });

  it('bearbeitet Fragen direkt mit neuer Version', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const qid = await oneApprovedQuestion();
    await adminEditQuestion(deps, admin, qid, good(7));
    const row = (await deps.db.query(
      'SELECT q.current_version, v.text FROM questions q JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version WHERE q.id = $1',
      [qid],
    )).rows[0]!;
    expect(row.current_version).toBe(2);
    expect(row.text).toContain('Nummer 7');
  });

  it('ändert beim Bearbeiten auch die Kategorie, ohne neue Version, wenn nur sie sich ändert', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const qid = await oneApprovedQuestion();
    const current = (await adminListQuestions(deps, admin, { limit: 100 })).questions.find((q) => q.id === qid)!;
    const target = current.categoryId === 'sport' ? 'geografie' : 'sport';
    await adminEditQuestion(deps, admin, qid, { ...current.content, categoryId: target });
    const row = (await deps.db.query('SELECT category_id, current_version FROM questions WHERE id = $1', [qid])).rows[0]!;
    expect(row).toMatchObject({ category_id: target, current_version: 1 });
    // Inhalt und Kategorie zugleich.
    await adminEditQuestion(deps, admin, qid, { ...good(9), categoryId: current.categoryId });
    const after = (await deps.db.query('SELECT category_id, current_version FROM questions WHERE id = $1', [qid])).rows[0]!;
    expect(after).toMatchObject({ category_id: current.categoryId, current_version: 2 });
    await expectQErr(adminEditQuestion(deps, admin, qid, { ...good(9), categoryId: 'gibtsnicht' }), 'invalid_input');
  });

  it('setzt jeden Status direkt, auch entfernte und gesperrte Fragen', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const qid = await oneApprovedQuestion();
    for (const status of ['locked', 'approved', 'removed', 'approved'] as const) {
      await adminSetQuestionStatus(deps, admin, qid, status);
      expect(await statusOf(qid)).toBe(status);
    }
    // Ein manuell gesperrte Frage erscheint im Review.
    await adminSetQuestionStatus(deps, admin, qid, 'locked');
    expect((await getReviewQueue(deps, admin)).reportedQuestions.map((q) => q.questionId)).toContain(qid);
  });

  it('aktiviert eine eingereichte Frage in Prüfung und schließt den offenen Beitrag ab', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const author = await makeUser(deps.db, 'author');
    const { questionId, contributionId } = await submitQuestion(deps, author, 'sport', good(11));
    expect(await statusOf(questionId)).toBe('pending');
    await adminSetQuestionStatus(deps, admin, questionId, 'approved');
    expect(await statusOf(questionId)).toBe('approved');
    const c = (await deps.db.query('SELECT status, reviewer_id FROM contributions WHERE id = $1', [contributionId])).rows[0]!;
    expect(c).toMatchObject({ status: 'accepted', reviewer_id: admin });
    // Der Autor bekommt die Anerkennung wie bei einer Freigabe im Review.
    const acc = (await deps.db.query('SELECT accepted_contributions, xp FROM accounts WHERE id = $1', [author])).rows[0]!;
    expect(acc.accepted_contributions).toBe(1);
    expect(acc.xp).toBeGreaterThan(0);
    expect((await getReviewQueue(deps, admin)).contributions).toEqual([]);
  });

  it('lehnt beim Entfernen einer Frage in Prüfung den Beitrag ab und lässt "in Prüfung" nur mit offenem Beitrag zu', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const author = await makeUser(deps.db, 'author');
    const { questionId, contributionId } = await submitQuestion(deps, author, 'sport', good(12));
    await adminSetQuestionStatus(deps, admin, questionId, 'removed');
    expect((await deps.db.query('SELECT status FROM contributions WHERE id = $1', [contributionId])).rows[0]!.status).toBe('rejected');
    await expectQErr(adminSetQuestionStatus(deps, admin, questionId, 'pending'), 'invalid_state');
    await expectQErr(adminSetQuestionStatus(deps, admin, questionId, 'bogus' as never), 'invalid_input');
  });

  // Fehler: Ein Admin, der die Frage selbst eingereicht hatte, bekam beim Statuswechsel einen 500er,
  // weil er als Prüfer seines eigenen Beitrags eingetragen wurde (Vier-Augen-Regel der Datenbank).
  it('aktiviert auch eigene eingereichte Fragen eines Admins, ohne sich selbst als Prüfer oder XP einzutragen', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const { questionId, contributionId } = await submitQuestion(deps, admin, 'sport', good(13));
    const xpBefore = (await deps.db.query('SELECT xp FROM accounts WHERE id = $1', [admin])).rows[0]!.xp;
    await adminSetQuestionStatus(deps, admin, questionId, 'approved');
    expect(await statusOf(questionId)).toBe('approved');
    const c = (await deps.db.query('SELECT status, reviewer_id FROM contributions WHERE id = $1', [contributionId])).rows[0]!;
    expect(c).toMatchObject({ status: 'accepted', reviewer_id: null });
    const acc = (await deps.db.query('SELECT xp, accepted_contributions FROM accounts WHERE id = $1', [admin])).rows[0]!;
    expect(acc).toMatchObject({ xp: xpBefore, accepted_contributions: 0 });
  });

  it('entfernt eigene eingereichte Fragen eines Admins als Rückzug, nicht als Ablehnung', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const { questionId, contributionId } = await submitQuestion(deps, admin, 'sport', good(14));
    await adminSetQuestionStatus(deps, admin, questionId, 'removed');
    expect(await statusOf(questionId)).toBe('removed');
    expect((await deps.db.query('SELECT status, reviewer_id FROM contributions WHERE id = $1', [contributionId])).rows[0]).toMatchObject({ status: 'withdrawn', reviewer_id: null });
    expect((await deps.db.query('SELECT rejected_contributions FROM accounts WHERE id = $1', [admin])).rows[0]!.rejected_contributions).toBe(0);
  });

  it('vergibt Admin-Rechte, aber nie an Gäste und lässt den letzten Admin bestehen', async () => {
    const admin = await makeUser(deps.db, 'admin');
    const other = await makeUser(deps.db, 'player');
    const guest = await makeAccount(deps.db, { guest: true });
    await expectQErr(setAdminFlag(deps, admin, guest, true), 'invalid_input');
    await expectQErr(setAdminFlag(deps, admin, admin, false), 'invalid_state');
    await setAdminFlag(deps, admin, other, true);
    expect((await getRoleInfo(deps, other)).role).toBe('admin');
    await setAdminFlag(deps, other, admin, false);
    expect((await getRoleInfo(deps, admin)).role).not.toBe('admin');
    await expectQErr(setAdminFlag(deps, other, other, false), 'invalid_state');
  });
});

describe('Zusammenspiel mit dem Spiel', () => {
  it('nimmt freigegebene Einreichungen in neue Partien auf', async () => {
    const gdeps: GameDeps = { db: deps.db, now: env.deps.now, rng: env.deps.rng };
    const author = await makeUser(deps.db, 'author');
    const reviewer = await makeUser(deps.db, 'reviewer');
    // Kategorie 'kunst' hat nur die Einreichungen und erreicht das Minimum von 6 Fragen.
    await deps.db.query("INSERT INTO categories (id, name) VALUES ('kunst', 'Kunst')");
    for (let i = 0; i < 6; i++) {
      const { contributionId } = await submitQuestion(deps, author, 'kunst', good(i));
      await decideContribution(deps, reviewer, contributionId, 'accept');
    }
    const a = await makeUser(deps.db, 'player');
    const b = await makeUser(deps.db, 'player');
    const { inviteCode } = await createFriendGame(gdeps, a);
    const { gameId } = await joinFriendGame(gdeps, inviteCode, b);
    const state = (await deps.db.query('SELECT state FROM games WHERE id = $1', [gameId])).rows[0]!.state;
    const offered = new Set<string>(state.rounds.flatMap((r: { categoryChoices: string[] }) => r.categoryChoices));
    expect(offered.has('kunst')).toBe(true);
    const round = state.rounds.findIndex((r: { categoryChoices: string[] }) => r.categoryChoices.includes('kunst'));
    if (round === 0) await expect(chooseCategory(gdeps, gameId, a, 'kunst')).resolves.toBeTruthy();
  });

  it('QuestionError ist von anderen Fehlern unterscheidbar', () => {
    expect(new QuestionError('forbidden', 'Das dürfen nur Admins.')).toBeInstanceOf(Error);
  });
});
