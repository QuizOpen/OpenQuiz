-- Clubs: Kreise von Spielern, die untereinander um Ligapunkte spielen (docs/clubs.md, ADR 0004).

CREATE TABLE clubs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  -- Fragensprache der Partien, die aus dem Club gestartet werden.
  language     text NOT NULL,
  -- Code des Clublinks; wird beim Erneuern ersetzt.
  invite_code  text NOT NULL UNIQUE,
  -- Ohne ON DELETE: Vor dem Löschen eines Kontos muss die Gründerrolle weitergegeben sein.
  founder_id   uuid NOT NULL REFERENCES accounts (id),
  created_at   timestamptz NOT NULL
);
CREATE INDEX clubs_founder_idx ON clubs (founder_id);

CREATE TABLE club_members (
  club_id     uuid NOT NULL REFERENCES clubs (id) ON DELETE CASCADE,
  account_id  uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  joined_at   timestamptz NOT NULL,
  PRIMARY KEY (club_id, account_id)
);
CREATE INDEX club_members_account_idx ON club_members (account_id);

-- Eine Zeile je Club, Partie und Spieler, geschrieben beim Partie-Ende. Sie bleibt, wenn jemand austritt.
CREATE TABLE club_results (
  club_id      uuid NOT NULL REFERENCES clubs (id) ON DELETE CASCADE,
  game_id      uuid NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  account_id   uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  opponent_id  uuid REFERENCES accounts (id) ON DELETE SET NULL,
  -- NULL: über der Wochengrenze, die Partie zählt in diesem Club nicht.
  points       smallint CHECK (points IN (0, 1, 3)),
  finished_at  timestamptz NOT NULL,
  PRIMARY KEY (club_id, game_id, account_id)
);
CREATE INDEX club_results_ranking_idx ON club_results (club_id, account_id, finished_at);
CREATE INDEX club_results_game_idx ON club_results (game_id);
CREATE INDEX club_results_account_idx ON club_results (account_id);
CREATE INDEX club_results_opponent_idx ON club_results (opponent_id);

-- `club_challenge`: aus einem Club gestartet, der Herausgeforderte kann ablehnen wie bei einer Revanche.
-- `club_id` nennt den Club dazu; wird er aufgelöst, bleibt die Herausforderung ablehnbar.
ALTER TABLE games ADD COLUMN club_challenge boolean NOT NULL DEFAULT false;
ALTER TABLE games ADD COLUMN club_id uuid REFERENCES clubs (id) ON DELETE SET NULL;
CREATE INDEX games_club_idx ON games (club_id) WHERE club_id IS NOT NULL;
