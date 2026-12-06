-- Jede XP-Vergabe wird festgehalten: Grundlage der Wochenrangliste und Nachvollziehbarkeit.
CREATE TABLE xp_events (
  id          bigserial PRIMARY KEY,
  account_id  uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  amount      integer NOT NULL,
  reason      text NOT NULL CHECK (reason IN ('game', 'streak', 'contribution', 'correction')),
  game_id     uuid REFERENCES games (id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL
);
CREATE INDEX xp_events_week_idx ON xp_events (created_at, account_id);
CREATE INDEX xp_events_account_idx ON xp_events (account_id, created_at DESC);
