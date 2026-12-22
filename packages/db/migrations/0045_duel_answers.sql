-- Duellfragen (docs/fragetypen.md, ADR 0007): Schätzfragen haben statt der richtigen Antwort einen richtigen Wert,
-- und das Antwortprotokoll kennt neben „richtig“ den Punkt, der erst mit der Antwort des Gegners feststeht.
ALTER TABLE question_versions ADD COLUMN estimate_target double precision;

ALTER TABLE answer_log
  -- NULL bei Fragen mit vier Antworten.
  ADD COLUMN duel text CHECK (duel IN ('zoom', 'estimate')),
  -- Gewählter Wert einer Schätzfrage; NULL = Zeitablauf. `choice` ist dort immer NULL, `correct` immer false.
  ADD COLUMN estimate double precision,
  -- Nur bei Duellfragen: NULL, solange der Punkt offen ist (auch für immer in abgebrochenen Partien).
  ADD COLUMN point boolean;
