-- Meldungen vor diesem Zeitpunkt zählen nicht mehr (nach Freigabe einer gesperrten Frage).
ALTER TABLE questions ADD COLUMN reports_reset_at timestamptz;

-- Index für die Review-Warteschlange gesperrter Fragen.
CREATE INDEX questions_locked_idx ON questions (created_at) WHERE status = 'locked';
CREATE INDEX question_reports_question_idx ON question_reports (question_id, created_at);
