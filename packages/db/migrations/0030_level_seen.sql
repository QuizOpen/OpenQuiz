-- Bis zu welchem Level die Medaille schon gezeigt wurde, damit sie je Konto nur einmal erscheint.
-- Bestehende Konten beginnen beim heutigen Level (wie core `levelFromXp`): keine nachgeholten Medaillen.
ALTER TABLE accounts ADD COLUMN level_seen integer NOT NULL DEFAULT 1;
UPDATE accounts SET level_seen = floor(sqrt(GREATEST(xp, 0) / 50.0))::int + 1;
