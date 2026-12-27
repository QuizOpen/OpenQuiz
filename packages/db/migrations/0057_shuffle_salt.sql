-- Geheimnis je Partie für die Mischung der Antworten: Ohne es ließe sich die Anzeige-Reihenfolge nachrechnen, bei
-- Reihenfolge-Fragen damit die Lösung. Partien von davor behalten NULL und ihre Reihenfolge, auch mit offener Frage;
-- deshalb kommt der Spaltenstandard erst nach der Spalte.
ALTER TABLE games ADD COLUMN shuffle_salt text;
ALTER TABLE games ALTER COLUMN shuffle_salt SET DEFAULT gen_random_uuid()::text;
