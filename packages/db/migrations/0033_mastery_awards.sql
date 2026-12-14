-- Kategorie-Meisterschaft: Jede Stufe bringt einmal XP und steht im Ergebnis der Partie, die sie erreicht hat.
CREATE TABLE mastery_awards (
  account_id   uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  category_id  text NOT NULL,
  tier         smallint NOT NULL CHECK (tier IN (1, 2, 3)),
  game_id      uuid REFERENCES games (id) ON DELETE SET NULL,
  awarded_at   timestamptz NOT NULL,
  PRIMARY KEY (account_id, category_id, tier)
);
CREATE INDEX mastery_awards_game_idx ON mastery_awards (game_id);

-- Schon erreichte Stufen gelten als vergeben: ohne nachträgliche XP und ohne Meldung.
INSERT INTO mastery_awards (account_id, category_id, tier, awarded_at)
SELECT c.account_id, c.category_id, t.tier, now()
  FROM (SELECT a.account_id, a.category_id, count(*) AS correct
          FROM answer_log a JOIN games g ON g.id = a.game_id
         WHERE a.account_id IS NOT NULL AND a.correct AND g.status <> 'cancelled'
         GROUP BY a.account_id, a.category_id) c
  JOIN (VALUES (1, 25), (2, 100), (3, 300)) AS t (tier, needed) ON c.correct >= t.needed;

ALTER TABLE xp_events DROP CONSTRAINT xp_events_reason_check;
ALTER TABLE xp_events ADD CONSTRAINT xp_events_reason_check
  CHECK (reason IN ('game', 'streak', 'contribution', 'correction', 'mastery'));
