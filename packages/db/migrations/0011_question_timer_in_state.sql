-- Die Uhr der offenen Frage gehört zum Spielzustand (GameState.questionStartedAt), nicht in eigene Spalten.
-- turn_started_at war nur gesetzt, solange die aktuelle Frage des Spielers am Zug lief; jeder Zug löschte es.
UPDATE games
   SET state = state || jsonb_build_object(
         'questionStartedAt',
         CASE WHEN turn_started_at IS NULL THEN NULL
              ELSE (extract(epoch FROM turn_started_at) * 1000)::bigint END)
 WHERE state IS NOT NULL;

ALTER TABLE games DROP COLUMN turn_key;
ALTER TABLE games DROP COLUMN turn_started_at;
