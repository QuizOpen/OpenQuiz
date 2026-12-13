-- Serie: Sie zählt jetzt die Tage mit selbst gewählter Antwort (`last_played_on` ist der letzte solche Tag).
-- Schutztage überbrücken verpasste Tage; bestehende Serien behalten ihren Stand und beginnen ohne Vorrat.
ALTER TABLE accounts
  ADD COLUMN streak_shields smallint NOT NULL DEFAULT 0 CHECK (streak_shields BETWEEN 0 AND 2);
