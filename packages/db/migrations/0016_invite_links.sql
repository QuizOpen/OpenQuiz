-- Persönlicher Einladungslink: gehört einem Spieler, läuft nie ab und lässt sich beliebig oft nutzen.
-- Jeder Beitritt startet eine neue Freundespartie gegen den Spieler, dem der Link gehört.
-- Ein Konto kann mehrere Codes halten (etwa nach dem Zusammenführen mit einem Gast); alle bleiben gültig.
CREATE TABLE invite_links (
  code        text PRIMARY KEY,
  account_id  uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  -- Sprache der Fragen in Partien über diesen Link; folgt der Sprache des Besitzers beim letzten Abruf.
  language    text NOT NULL,
  created_at  timestamptz NOT NULL
);
CREATE INDEX invite_links_account_idx ON invite_links (account_id, created_at);
