-- Kategorie „Schätzen“ (docs/fragetypen.md): Eine Schätzfrage hat statt der vier Antworten einen Regler
-- von `estimate_min` bis `estimate_max` in Schritten von `estimate_step`, mit dem richtigen Wert `estimate_target`
-- (seit 0045). `answers` ist dort leer und `correct_index` ohne Bedeutung.
ALTER TABLE question_versions
  ADD COLUMN estimate_min double precision,
  ADD COLUMN estimate_max double precision,
  ADD COLUMN estimate_step double precision,
  -- Einheit in der Sprache der Frage; NULL bei Jahreszahlen.
  ADD COLUMN estimate_unit text,
  ADD CONSTRAINT question_versions_estimate_check CHECK (
    num_nonnulls(estimate_min, estimate_max, estimate_step) IN (0, 3)
    AND (estimate_min IS NULL OR (estimate_target IS NOT NULL AND estimate_step > 0
      AND estimate_target BETWEEN estimate_min AND estimate_max AND estimate_min < estimate_max))),
  DROP CONSTRAINT question_versions_answers_check,
  ADD CONSTRAINT question_versions_answers_check
    CHECK (cardinality(answers) = CASE WHEN estimate_min IS NULL THEN 4 ELSE 0 END);
