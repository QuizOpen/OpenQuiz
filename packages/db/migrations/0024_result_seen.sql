-- Ob der Spieler in Slot 0 bzw. 1 das Ergebnis der beendeten Partie gesehen hat. Bis dahin steht sie auf
-- seiner Startseite unter „Neue Ergebnisse“: Den letzten Zug macht nur einer, der andere bekäme das Ende sonst nicht mit.
ALTER TABLE games ADD COLUMN result_seen0 boolean NOT NULL DEFAULT false;
ALTER TABLE games ADD COLUMN result_seen1 boolean NOT NULL DEFAULT false;

-- Schon beendete Partien gelten als gesehen.
UPDATE games SET result_seen0 = true, result_seen1 = true WHERE status IN ('finished', 'forfeited');
