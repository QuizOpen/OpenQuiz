-- Bildfragen (docs/fragetypen.md, „Gilt für alle Bildfragen“). Die Bilddateien liegen in data/images; hier stehen ihr
-- neutraler Name, die Maße und die Angaben, die die Lizenz verlangt. Ein Bild dient allen Sprachen, der Alternativtext
-- gehört deshalb zur Fassung. Welche Fragen ein Bild haben, legt der Fragetyp ihrer Kategorie fest.
CREATE TABLE images (
  file text PRIMARY KEY CHECK (file ~ '^[0-9a-f]{32}\.webp$'),
  width integer NOT NULL CHECK (width > 0),
  height integer NOT NULL CHECK (height > 0),
  license text NOT NULL,
  author text,
  -- Titel und Quelle verraten oft die Lösung: Die API gibt sie erst nach der Antwort heraus.
  title text,
  source_url text,
  modified boolean NOT NULL DEFAULT false
);

ALTER TABLE question_versions
  ADD COLUMN image text REFERENCES images (file),
  ADD COLUMN image_alt text,
  ADD CONSTRAINT question_versions_image_alt CHECK ((image IS NULL) = (image_alt IS NULL));
