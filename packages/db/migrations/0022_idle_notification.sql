-- Erinnerung an abwesende Spieler, die am Zug sind, und die letzte Warnung vor dem Verfall (`last_call`).
-- `last_active_at` ist die letzte Anfrage, die der Spieler selbst ausgelöst hat. `last_seen_at` taugt dafür
-- nicht: Der Hintergrund-Abruf des Postfachs (F-Droid-App) setzt es auch, wenn niemand hinsieht.
ALTER TABLE accounts ADD COLUMN last_active_at timestamptz;
UPDATE accounts SET last_active_at = last_seen_at;
ALTER TABLE accounts ALTER COLUMN last_active_at SET DEFAULT now(), ALTER COLUMN last_active_at SET NOT NULL;
-- Wann zuletzt erinnert wurde; erst nach neuer Aktivität gibt es wieder eine Erinnerung.
ALTER TABLE accounts ADD COLUMN idle_notified_at timestamptz;

ALTER TABLE notifications DROP CONSTRAINT notifications_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind_check
  CHECK (kind IN ('game_started', 'your_turn', 'reminder', 'game_finished', 'idle', 'last_call'));
