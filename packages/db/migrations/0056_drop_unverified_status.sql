-- Der Status „ungeprüft“ entfällt: Importierte Fragen sind sofort im Spiel, eingereichte warten als „in Prüfung“.
-- Was auf einer Instanz noch ungeprüft ist, war nie im Spiel und wird „entfernt“; ein Admin kann es freigeben.
UPDATE questions SET status = 'removed' WHERE status = 'unverified';

-- Postgres kann einen Wert nicht aus einem Aufzählungstyp streichen, deshalb ein neuer Typ. Die Teilindizes
-- hängen am alten und werden neu angelegt.
DROP INDEX questions_pool_idx;
DROP INDEX questions_locked_idx;
ALTER TYPE question_status RENAME TO question_status_old;
CREATE TYPE question_status AS ENUM ('pending', 'approved', 'locked', 'removed');
ALTER TABLE questions
  ALTER COLUMN status DROP DEFAULT,
  ALTER COLUMN status TYPE question_status USING status::text::question_status;
DROP TYPE question_status_old;
CREATE INDEX questions_pool_idx ON questions (category_id, language) WHERE status = 'approved';
CREATE INDEX questions_locked_idx ON questions (created_at) WHERE status = 'locked';
