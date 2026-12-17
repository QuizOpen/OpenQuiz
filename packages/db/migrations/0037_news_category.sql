-- Kategorie „Aktuelles (KI)“: Fragen zu Ereignissen der letzten Wochen, die eine KI aus Nachrichtenquellen erzeugt.
-- Eine Frage verfällt zu `expires_at`; danach wird sie nur noch als Ersatz gestellt, wenn für eine laufende Partie
-- keine frische Frage mehr übrig ist. NULL heißt: verfällt nie (alle anderen Fragen).
INSERT INTO categories (id, name, language, position) VALUES ('aktuelles', 'Aktuelles (KI)', 'de', 13)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE questions ADD COLUMN expires_at timestamptz;

-- Jede Wochenausgabe wird genau einmal übernommen. Danach gehören die Fragen der Datenbank und werden dort
-- gepflegt (melden, korrigieren, entfernen); eine erneut gelesene Datei überschreibt nichts.
-- finished_at NULL heißt: begonnen, aber nicht abgeschlossen (wird beim nächsten Lauf fortgesetzt).
CREATE TABLE news_editions (
  file        text PRIMARY KEY,
  edition     date NOT NULL,
  started_at  timestamptz NOT NULL,
  finished_at timestamptz,
  imported    integer NOT NULL DEFAULT 0
);
