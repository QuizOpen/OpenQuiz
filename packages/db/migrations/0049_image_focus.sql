-- Zoomfragen (docs/fragetypen.md): Je Bild steht, an welcher Stelle der Ausschnitt beginnt, als Anteil von Breite und
-- Höhe. Andere Bilder haben keinen Startpunkt.
ALTER TABLE images
  ADD COLUMN focus_x real CHECK (focus_x BETWEEN 0 AND 1),
  ADD COLUMN focus_y real CHECK (focus_y BETWEEN 0 AND 1),
  ADD CONSTRAINT images_focus CHECK ((focus_x IS NULL) = (focus_y IS NULL));
