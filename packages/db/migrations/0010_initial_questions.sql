-- Erstbefüllung mit den mitgelieferten Fragen (data/questions) merken.
-- finished_at NULL heißt: begonnen, aber nicht abgeschlossen (wird beim nächsten Start fortgesetzt).
CREATE TABLE initial_question_import (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
-- Bestehende Instanzen haben ihre Fragen schon: dort nichts mehr automatisch importieren.
INSERT INTO initial_question_import (started_at, finished_at)
SELECT now(), now() WHERE EXISTS (SELECT 1 FROM questions);
