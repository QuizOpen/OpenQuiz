-- Sichtbare Serie: längste Serie, die von Schutztagen überbrückten Tage (Wochenleiste) und die abschaltbare
-- Warnung am Abend. `reminded_on` und `streak_warned_on` sind Kalendertage in der Zeitzone der Instanz und
-- sorgen dafür, dass höchstens eine Motivations-Benachrichtigung am Tag kommt.
ALTER TABLE accounts
  ADD COLUMN longest_streak    integer NOT NULL DEFAULT 0,
  ADD COLUMN streak_bridged    date[] NOT NULL DEFAULT '{}',
  ADD COLUMN streak_warning    boolean NOT NULL DEFAULT true,
  ADD COLUMN streak_warned_on  date,
  ADD COLUMN reminded_on       date;
UPDATE accounts SET longest_streak = streak_days;

ALTER TABLE notifications DROP CONSTRAINT notifications_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind_check
  CHECK (kind IN ('game_started', 'your_turn', 'reminder', 'game_finished', 'idle', 'last_call', 'streak'));
