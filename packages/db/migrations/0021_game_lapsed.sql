-- Verfall vor der ersten gemeinsamen Runde: Die Partie ist dann abgebrochen statt gewertet (ADR 0003).
-- `lapsed` unterscheidet sie von einer abgelehnten Revanche.
ALTER TABLE games ADD COLUMN lapsed boolean NOT NULL DEFAULT false;
