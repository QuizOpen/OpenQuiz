-- Gegnersuche nach Sprache trennen: Wartende werden nur mit Spielern derselben Sprache gepaart.
ALTER TABLE matchmaking_queue ADD COLUMN language text NOT NULL DEFAULT 'de';
DROP INDEX matchmaking_queue_open_idx;
CREATE INDEX matchmaking_queue_open_idx ON matchmaking_queue (language, elo) WHERE game_id IS NULL;
