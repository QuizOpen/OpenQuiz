-- Indizes auf Spalten, die auf `accounts` verweisen und noch keinen hatten.
-- Ohne sie durchsucht Postgres beim Löschen eines Kontos (tägliches Aufräumen inaktiver Gäste, ON DELETE
-- CASCADE / SET NULL) und beim Zusammenführen eines Gasts jede dieser Tabellen ganz, einmal pro Konto.
CREATE INDEX sessions_account_idx ON sessions (account_id);
CREATE INDEX login_tokens_merge_guest_idx ON login_tokens (merge_guest_id) WHERE merge_guest_id IS NOT NULL;
CREATE INDEX blocks_blocked_idx ON blocks (blocked_id);
CREATE INDEX questions_created_by_idx ON questions (created_by) WHERE created_by IS NOT NULL;
CREATE INDEX question_versions_authored_by_idx ON question_versions (authored_by) WHERE authored_by IS NOT NULL;
CREATE INDEX contributions_author_idx ON contributions (author_id);
CREATE INDEX contributions_reviewer_idx ON contributions (reviewer_id) WHERE reviewer_id IS NOT NULL;
CREATE INDEX question_reports_reporter_idx ON question_reports (reporter_id);

-- Für das regelmäßige Löschen abgelaufener Sitzungen und Login-Token (`purgeExpiredLogins`).
CREATE INDEX sessions_expires_idx ON sessions (expires_at);
CREATE INDEX login_tokens_expires_idx ON login_tokens (expires_at);
