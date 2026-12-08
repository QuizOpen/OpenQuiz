-- Auswertung: jede gegebene Antwort und jede Kategoriewahl als eigene Zeile.
-- Der Spielzustand (games.state) bleibt die Quelle der Partie; diese Tabellen sind für Trefferquote,
-- Antwortverteilung, Trennschärfe und Kategoriewahl da und werden im selben Zug geschrieben.

CREATE TABLE answer_log (
  game_id         uuid NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  round_index     smallint NOT NULL,
  question_index  smallint NOT NULL,
  slot            smallint NOT NULL CHECK (slot IN (0, 1)),
  question_id     uuid NOT NULL,
  version         integer NOT NULL,
  category_id     text NOT NULL,
  -- Gelöschte Gäste: die Antwort bleibt anonym für die Statistik der Frage erhalten.
  account_id      uuid REFERENCES accounts (id) ON DELETE SET NULL,
  mode            game_mode NOT NULL,
  -- Elo des Spielers beim Antworten (für die Trennschärfe); NULL, wenn unbekannt.
  elo             integer,
  -- Gespeicherter Antwort-Index der Fassung (nicht die angezeigte Position); NULL = Zeitablauf.
  choice          smallint CHECK (choice BETWEEN 0 AND 3),
  correct         boolean NOT NULL,
  elapsed_ms      integer NOT NULL,
  answered_at     timestamptz NOT NULL,
  PRIMARY KEY (game_id, round_index, question_index, slot),
  FOREIGN KEY (question_id, version) REFERENCES question_versions (question_id, version) ON DELETE CASCADE
);
CREATE INDEX answer_log_question_idx ON answer_log (question_id, version);
CREATE INDEX answer_log_account_idx ON answer_log (account_id);
CREATE INDEX answer_log_time_idx ON answer_log (answered_at);

CREATE TABLE category_picks (
  game_id      uuid NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  round_index  smallint NOT NULL,
  mode         game_mode NOT NULL,
  offered      text[] NOT NULL,
  chosen       text NOT NULL,
  picked_at    timestamptz NOT NULL,
  PRIMARY KEY (game_id, round_index)
);
CREATE INDEX category_picks_time_idx ON category_picks (picked_at);

-- Rückwirkend aus allen bisherigen Partien. Ein genauer Zeitpunkt pro Antwort steht nicht im Zustand;
-- es gilt die letzte Aktivität der Partie. Partien von vor der Umstellung auf Fassungen bekommen die
-- Fassung, die beim Anlegen der Partie galt. Elo ist nur aus Zufallspartien bekannt (elo_before).
INSERT INTO answer_log (game_id, round_index, question_index, slot, question_id, version, category_id,
                        account_id, mode, elo, choice, correct, elapsed_ms, answered_at)
SELECT g.id, r.ri - 1, a.qi - 1, s.si - 1, q.id, v.version, r.round->>'categoryId',
       acc.id, g.mode,
       CASE WHEN g.mode = 'random' THEN g.elo_before[s.si] END,
       (a.ans->>'choice')::smallint, (a.ans->>'correct')::boolean, (a.ans->>'elapsedMs')::int,
       g.last_activity_at
  FROM games g
 CROSS JOIN LATERAL jsonb_array_elements(g.state->'rounds') WITH ORDINALITY r(round, ri)
 CROSS JOIN LATERAL jsonb_array_elements(r.round->'answers') WITH ORDINALITY s(side, si)
 CROSS JOIN LATERAL jsonb_array_elements(s.side) WITH ORDINALITY a(ans, qi)
  JOIN questions q ON q.id::text = a.ans->>'questionId'
 CROSS JOIN LATERAL (
   SELECT COALESCE(
            (SELECT pv.version FROM question_versions pv
              WHERE pv.question_id = q.id AND pv.version = (r.round->'questions'->(a.qi::int - 1)->>'version')::int),
            (SELECT max(pv.version) FROM question_versions pv WHERE pv.question_id = q.id AND pv.created_at <= g.created_at),
            (SELECT min(pv.version) FROM question_versions pv WHERE pv.question_id = q.id)) AS version
 ) v
  LEFT JOIN accounts acc ON acc.id::text = g.state->'players'->>(s.si::int - 1)
 WHERE g.state IS NOT NULL AND v.version IS NOT NULL;

INSERT INTO category_picks (game_id, round_index, mode, offered, chosen, picked_at)
SELECT g.id, r.ri - 1, g.mode,
       ARRAY(SELECT jsonb_array_elements_text(r.round->'categoryChoices')),
       r.round->>'categoryId', g.last_activity_at
  FROM games g
 CROSS JOIN LATERAL jsonb_array_elements(g.state->'rounds') WITH ORDINALITY r(round, ri)
 WHERE g.state IS NOT NULL AND r.round->>'categoryId' IS NOT NULL;

-- Die angegebene Schwierigkeit sagte nichts aus (viele Quellen ohne Einstufung); gemessen wird jetzt die Trefferquote.
ALTER TABLE question_versions DROP COLUMN difficulty;
DROP TYPE difficulty;
