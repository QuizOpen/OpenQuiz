-- Freunde: gespeicherte Gegner, die ein Spieler direkt zu einer Freundespartie herausfordern kann.
-- Die Liste gehört dem, der sie anlegt; der andere muss nicht zustimmen (er kann blockieren).
-- Hinzufügen geht nur nach einer gemeinsamen Partie, damit niemand Fremde mit Partien überzieht.
CREATE TABLE friends (
  account_id  uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  friend_id   uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL,
  PRIMARY KEY (account_id, friend_id),
  CHECK (account_id <> friend_id)
);
CREATE INDEX friends_friend_idx ON friends (friend_id);
