-- Die Kategoriewahl braucht zu jeder Frage der Kategorie nur die richtige Antwort ihrer aktuellen Fassung.
-- Ohne diesen Index liest die Datenbank dafür bei jeder Wahl die ganze Tabelle samt Fragetexten.
CREATE INDEX question_versions_correct_idx ON question_versions (question_id, version) INCLUDE (correct_index);
