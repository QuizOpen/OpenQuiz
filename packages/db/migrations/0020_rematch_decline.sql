-- Revanche ablehnen: Der Eingeladene kann eine Revanche ablehnen, solange er nicht gespielt hat.
-- Die Partie ist dann abgebrochen und geht in keine Statistik ein. `rematch` merkt, welche Partien
-- als Revanche angelegt wurden (Spieler 0 ist der Einladende, Spieler 1 der Eingeladene).
-- Der neue Statuswert wird in dieser Migration nicht verwendet (ADD VALUE gilt erst nach dem Commit).
ALTER TYPE game_status ADD VALUE IF NOT EXISTS 'cancelled';
ALTER TABLE games ADD COLUMN rematch boolean NOT NULL DEFAULT false;
