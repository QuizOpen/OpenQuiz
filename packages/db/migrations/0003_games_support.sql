-- Wartende Partien (Einladungslink) haben noch keinen Spielzustand.
ALTER TABLE games ALTER COLUMN state DROP NOT NULL;

-- Serverseitige Zeitmessung: Wann wurde die aktuelle Frage ausgeliefert?
ALTER TABLE games ADD COLUMN turn_key text;
ALTER TABLE games ADD COLUMN turn_started_at timestamptz;

ALTER TABLE games ADD COLUMN language text NOT NULL DEFAULT 'de';

CREATE INDEX games_waiting_idx ON games (created_at) WHERE status = 'waiting';
