-- Partyhut und Krone sind jetzt Freischaltungen (Level 2 und 12). Bestehende Konten legen sie ab
-- (bisher nur Testkonten); wer das Level hat, wählt sie neu. Rahmen und alles andere bleiben.
-- Avatar: tier-farbe-zubehör[-rahmen], Zubehör 3 ist der Partyhut, 4 die Krone.
UPDATE accounts SET avatar = regexp_replace(avatar, '^([a-z]+-[0-9]-)[34]', '\10')
 WHERE avatar ~ '^[a-z]+-[0-9]-[34](-|$)';
