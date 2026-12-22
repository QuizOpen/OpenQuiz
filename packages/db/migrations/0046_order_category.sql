-- Kategorie „Reihenfolge“ (docs/fragetypen.md): vier Einträge sortieren, richtig nur, wenn alles stimmt.
INSERT INTO categories (id, name, language, position, question_type) VALUES ('reihenfolge', 'Reihenfolge', 'de', 15, 'order')
ON CONFLICT (id) DO NOTHING;

-- `answers` speichert bei diesen Fragen die richtige Folge (`correct_index` ist 0), hier steht je Eintrag der Wert,
-- nach dem sortiert wird (Jahr, Höhe …), wie ihn die Auflösung zeigt. Andere Fragen haben keinen.
ALTER TABLE question_versions ADD COLUMN answer_values text[] CHECK (array_length(answer_values, 1) = 4);

-- Die Antwort auf eine Reihenfolge-Frage ist die Nummer der gewählten Folge (24 Möglichkeiten, 0 ist richtig).
ALTER TABLE answer_log
  DROP CONSTRAINT answer_log_choice_check,
  ADD CONSTRAINT answer_log_choice_check CHECK (choice BETWEEN 0 AND 23);
