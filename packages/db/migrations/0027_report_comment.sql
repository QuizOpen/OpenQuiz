-- Freiwilliger Kommentar zu einer Meldung: was genau an der Frage nicht stimmt.
ALTER TABLE question_reports ADD COLUMN comment text CHECK (char_length(comment) <= 500);
