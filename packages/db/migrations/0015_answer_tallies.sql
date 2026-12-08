-- Balancing: Zahl der Antworten und richtigen Antworten je Fassung, damit die Fragenauswahl beim Wählen
-- der Kategorie das Band jeder Frage kennt, ohne das ganze Antwortprotokoll zu zählen.
-- Wird mit jeder neuen Zeile in answer_log im selben Statement fortgeschrieben.

CREATE TABLE answer_tallies (
  question_id  uuid NOT NULL,
  version      integer NOT NULL,
  answers      integer NOT NULL DEFAULT 0,
  correct      integer NOT NULL DEFAULT 0,
  PRIMARY KEY (question_id, version),
  FOREIGN KEY (question_id, version) REFERENCES question_versions (question_id, version) ON DELETE CASCADE
);

INSERT INTO answer_tallies (question_id, version, answers, correct)
SELECT question_id, version, count(*), count(*) FILTER (WHERE correct)
  FROM answer_log
 GROUP BY question_id, version;
