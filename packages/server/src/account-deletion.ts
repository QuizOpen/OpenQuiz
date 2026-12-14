import { AuthError, normalizeEmail } from './auth';
import { leaveAllClubs } from './clubs/membership';
import { GameError, forfeitGame } from './games';
import { QuestionError, requirePermission } from './questions';
import type { Services } from './services';

/**
 * Löschen eines fremden Kontos durch einen Admin, mit denselben Folgen wie `deleteAccount`. Das eigene Konto
 * geht nur über den Weg für Inhaber, damit niemand sich in der Kontenliste versehentlich selbst entfernt;
 * damit bleibt auch immer ein Admin übrig.
 */
export async function adminDeleteAccount(
  services: Pick<Services, 'db' | 'games' | 'questions'>,
  adminId: string,
  targetId: string,
): Promise<void> {
  await requirePermission(services.questions, adminId, 'manage_users');
  if (targetId.toLowerCase() === adminId) {
    throw new QuestionError('invalid_state', 'Dein eigenes Konto kannst du hier nicht löschen. Nimm dafür „Konto löschen“ im Menü.');
  }
  const target = await services.db.query('SELECT 1 FROM accounts WHERE id = $1 AND deleted_at IS NULL', [targetId]);
  if (!target.rows[0]) throw new QuestionError('not_found', 'Konto nicht gefunden');
  await deleteAccount(services, targetId);
}

/**
 * Löscht das Konto samt allem, was an ihm hängt, auf Wunsch des Inhabers (Art. 17 DSGVO) oder durch einen Admin.
 * Gäste und registrierte Konten gehen denselben Weg.
 *
 * Verschwindet: das Konto mit Spitzname, Avatar, E-Mail-Adresse, Fortschritt, Sitzungen und Geräten für
 * Benachrichtigungen, Freunden, Blockierungen, Einladungslinks, Clubmitgliedschaften, Meldungen und gesehenen Fragen; dazu offene
 * Login-Links und die Zähler gegen Missbrauch zur E-Mail-Adresse. Das erledigen die Fremdschlüssel von `accounts`
 * (`ON DELETE CASCADE` oder `SET NULL`); neue Tabellen mit Verweis auf ein Konto erzwingt der Test in auth.test.ts.
 *
 * Bleibt: Partien für den Gegner (dort steht „Gelöschter Spieler“), angenommene Fragen im Katalog (CC BY-SA, ohne
 * Bezug zum Konto) und die anonymisierten Antworten für die Statistik der Fragen (`answer_log.account_id` wird NULL).
 *
 * Vorher werden laufende Partien aufgegeben, damit der Gegner sofort gewinnt statt drei Tage auf einen Zug zu
 * warten, und wartende Einladungen und eigene offene Beiträge zurückgezogen, damit nichts ohne Besitzer in der
 * Warteschlange oder unter einem Einladungslink liegen bleibt.
 */
export async function deleteAccount(services: Pick<Services, 'db' | 'games'>, accountId: string): Promise<void> {
  const { db, games } = services;

  const account = await db.query<{ email: string | null; is_admin: boolean }>(
    'SELECT email::text AS email, is_admin FROM accounts WHERE id = $1 AND deleted_at IS NULL',
    [accountId],
  );
  if (!account.rows[0]) throw new AuthError('unauthenticated', 'Konto nicht gefunden');
  const { email, is_admin: isAdmin } = account.rows[0];

  // Wie beim Entziehen der Admin-Rechte: Die Instanz braucht immer einen Admin.
  if (isAdmin) {
    const others = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM accounts WHERE is_admin AND id <> $1', [accountId]);
    if (others.rows[0]!.n === 0) {
      throw new AuthError('invalid_state', 'Du bist der letzte Admin. Gib die Admin-Rechte an jemanden weiter, bevor du dein Konto löschst');
    }
  }

  const active = await db.query<{ id: string }>(
    `SELECT id FROM games WHERE status = 'active' AND (player0_id = $1 OR player1_id = $1) ORDER BY created_at, id`,
    [accountId],
  );
  for (const { id } of active.rows) {
    try {
      await forfeitGame(games, id, accountId);
    } catch (err) {
      // Die Partie ist zwischenzeitlich zu Ende gegangen: dann gibt es nichts mehr aufzugeben.
      if (!(err instanceof GameError)) throw err;
    }
  }

  await db.transaction(async (tx) => {
    await tx.query(`DELETE FROM games WHERE status = 'waiting' AND (player0_id = $1 OR player1_id = $1)`, [accountId]);

    // Offene Beiträge: eine eingereichte Frage ganz entfernen, bei einer Korrektur nur deren Fassung. Sonst bliebe sie
    // ohne Beitrag für immer „in Prüfung“, und niemand sähe sie in der Warteschlange.
    const open = await tx.query<{ kind: string; question_id: string; version: number }>(
      `SELECT kind, question_id, version FROM contributions WHERE author_id = $1 AND status = 'pending'`,
      [accountId],
    );
    for (const c of open.rows) {
      if (c.kind === 'new_question') {
        await tx.query('DELETE FROM questions WHERE id = $1', [c.question_id]);
      } else {
        await tx.query('DELETE FROM contributions WHERE author_id = $1 AND question_id = $2 AND version = $3', [accountId, c.question_id, c.version]);
        await tx.query('DELETE FROM question_versions WHERE question_id = $1 AND version = $2', [c.question_id, c.version]);
      }
    }

    if (email) {
      await tx.query('DELETE FROM login_tokens WHERE email = $1', [email]);
      await tx.query('DELETE FROM rate_limit_events WHERE key = $1', [`login:email:${normalizeEmail(email)}`]);
    }
    await leaveAllClubs(tx, accountId);
    await tx.query('DELETE FROM accounts WHERE id = $1', [accountId]);
  });
}
