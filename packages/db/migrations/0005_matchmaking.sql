-- Warteschlange für Zufallsgegner. Wer einen passenden Gegner findet, trägt die Partie in die Zeile des Wartenden ein.
CREATE TABLE matchmaking_queue (
  account_id  uuid PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  elo         integer NOT NULL,
  joined_at   timestamptz NOT NULL,
  game_id     uuid REFERENCES games (id) ON DELETE SET NULL
);
CREATE INDEX matchmaking_queue_open_idx ON matchmaking_queue (elo) WHERE game_id IS NULL;
