-- Fragetypen (docs/fragetypen.md, „Alte Apps“): Jede Kategorie hat genau einen, und je Konto steht, was die zuletzt
-- benutzte Oberfläche darstellen kann. Ohne Meldung gilt nur Text mit vier Antworten.
ALTER TABLE categories ADD COLUMN question_type text NOT NULL DEFAULT 'text';
ALTER TABLE accounts ADD COLUMN question_types text[] NOT NULL DEFAULT '{text}';
