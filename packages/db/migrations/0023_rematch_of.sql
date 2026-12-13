-- Aus welcher beendeten Partie eine Revanche entstanden ist, damit die Beendet-Liste sie markieren kann.
-- NULL bei allen anderen Partien.
ALTER TABLE games ADD COLUMN rematch_of uuid REFERENCES games(id) ON DELETE SET NULL;
CREATE INDEX games_rematch_of_idx ON games (rematch_of);

-- Bestehende Revanchen: Die Ausgangspartie wurde nicht gespeichert. Angenommen wird die zuletzt beendete
-- Partie desselben Paares vor dem Anlegen der Revanche (dort steht der Knopf „Revanche“ meistens).
UPDATE games r
   SET rematch_of = (
         SELECT g.id FROM games g
          WHERE g.status IN ('finished', 'forfeited')
            AND g.finished_at <= r.created_at
            AND ((g.player0_id = r.player0_id AND g.player1_id = r.player1_id)
              OR (g.player0_id = r.player1_id AND g.player1_id = r.player0_id))
          ORDER BY g.finished_at DESC, g.id
          LIMIT 1)
 WHERE r.rematch;
