# Balancing: Trefferquote auf etwa 2/3

Status: **Weg A umgesetzt** (siehe „Entscheidungen“ und „Umsetzung“). Die Wege B und C bleiben Optionen für später. Begriffe: [Glossar](../GLOSSARY.md) (Trefferquote, Band).

## Ziel und Kennzahl

Ein durchschnittlicher **Spieler** beantwortet etwa 2/3 der Fragen richtig. Gemessen wird das als Median der **Trefferquote** der Spieler in **Zufallspartien** der letzten 30 Tage, Zielbereich 62 bis 72 %. Gezählt werden Spieler ab 3 Zufallspartien im Zeitraum. Die Zahl steht im Admin-Bereich unter „Statistik“; Schwellen in `settings` (Schlüssel `stats`).

## Was das Spiel heute leicht macht

| Ursache | Wo im Code | Wirkung |
| --- | --- | --- |
| Fragen werden innerhalb der Kategorie rein zufällig gezogen, nur ungesehene zuerst | `pickQuestions` in `packages/core/src/selection.ts` | Die Trefferquote ist der Durchschnitt des Pools. Ist der Pool leicht, ist das Spiel leicht, und nichts steuert dagegen. |
| Wer wählt, nimmt aus drei **Kategorien** seine stärkste | `GAME_CONFIG.categoryChoices = 3` | Die Hälfte der **Runden** spielt jeder in einer selbst gewählten Stärke. |
| Vier Antworten, oft mit schwachen falschen Antworten | Fragedateien, Importe | Ausschlussverfahren: Wer zwei falsche Antworten sicher streicht, hat 50 % auch ohne Wissen. Raten allein ergibt 25 %. |
| 20 s pro Frage, asynchrones Spiel | `GAME_CONFIG.secondsPerQuestion` | Genug Zeit, um nachzudenken, bei kurzen Fragen auch zum Nachschlagen. |
| Kleine Kategorien wiederholen sich | deutsch: Essen 94, Politik 150, Film 184 Fragen | Vielspieler sehen Fragen erneut und erinnern sich an die Antwort. |

Wie stark jede Ursache wirkt, ist offen. Die Messungen unten klären das, bevor etwas umgebaut wird.

## Schritt 0: Messen (vor jeder Änderung)

Nach ein bis zwei Wochen Spielbetrieb mit dem Antwortprotokoll auf der Produktionsdatenbank ausführen. Die Kennzahl selbst zeigt der Admin-Bereich; diese Abfragen zerlegen sie in die Ursachen. Schätzfragen haben keine Trefferquote: Sobald es welche gibt, in jeder Abfrage `duel IS DISTINCT FROM 'estimate'` ergänzen.

```sql
-- 1. Wählervorteil: Trefferquote in selbst gewählten gegenüber fremd gewählten Kategorien (Zufallspartien)
SELECT l.slot = (g.state->'rounds'->l.round_index->>'chooser')::int AS selbst_gewaehlt,
       count(*) AS antworten, round(avg(l.correct::int), 3) AS trefferquote
  FROM answer_log l JOIN games g ON g.id = l.game_id
 WHERE l.mode = 'random' AND l.answered_at > now() - interval '30 days'
 GROUP BY 1;

-- 2. Antwortzeit: bindet das Zeitlimit? Sind späte Antworten auffällig oft richtig (Nachschlagen)?
SELECT width_bucket(elapsed_ms, 0, 20000, 4) AS viertel_der_zeit,
       count(*) AS antworten, round(avg(correct::int), 3) AS trefferquote
  FROM answer_log
 WHERE choice IS NOT NULL AND answered_at > now() - interval '30 days'
 GROUP BY 1 ORDER BY 1;

-- 3. Wiederholungen: erste Begegnung gegenüber wiederholter Frage
SELECT wiederholt, count(*) AS antworten, round(avg(correct::int), 3) AS trefferquote
  FROM (SELECT correct, row_number() OVER (PARTITION BY account_id, question_id ORDER BY answered_at) > 1 AS wiederholt
          FROM answer_log WHERE account_id IS NOT NULL) x
 GROUP BY 1;

-- 4. Wie schwer ist der Pool? Fassungen mit mindestens 20 Antworten nach Trefferquote
SELECT width_bucket(c::float8 / n, 0, 1.0001, 10) * 10 AS bis_prozent, count(*) AS fassungen
  FROM (SELECT question_id, version, count(*) AS n, count(*) FILTER (WHERE correct) AS c
          FROM answer_log GROUP BY 1, 2 HAVING count(*) >= 20) v
 GROUP BY 1 ORDER BY 1;

-- 5. Tote falsche Antworten: Anteil der Fassungen, bei denen mindestens eine falsche Antwort fast nie gewählt wird
SELECT count(*) FILTER (WHERE min_falsch < 0.03) AS mit_toter_antwort, count(*) AS fassungen
  FROM (SELECT l.question_id, l.version,
               min(share) AS min_falsch
          FROM (SELECT question_id, version, i,
                       count(*) FILTER (WHERE choice = i)::float8 / count(*) AS share
                  FROM answer_log CROSS JOIN generate_series(0, 3) AS i
                 GROUP BY 1, 2, 3 HAVING count(*) >= 20) l
          JOIN question_versions v ON v.question_id = l.question_id AND v.version = l.version
         WHERE l.i <> v.correct_index
         GROUP BY 1, 2) x;
```

Was die Ergebnisse bedeuten:

- **1** zeigt, wie viel die Kategoriewahl ausmacht. Da die Kategoriewahl bleibt, muss Weg A diesen Vorteil mit ausgleichen: Er zeigt, wie weit die Bänder unter 2/3 liegen müssen.
- **2** zeigt, ob das Zeitlimit greift. Steigt die Trefferquote im letzten Viertel, wird nachgeschlagen; das Zeitlimit bleibt trotzdem (Spielgefühl), Fragen mit kurzer Antwortzeit und hoher Trefferquote landen dann im Band „leicht“.
- **3** zeigt den Gedächtniseffekt. Ein großer Abstand spricht für mehr Fragen in kleinen Kategorien.
- **4** zeigt, ob der Pool das Ziel überhaupt hergibt. Liegt fast alles über 80 %, kann keine Auswahl 2/3 erreichen; dann braucht es schwerere Fragen (B4), bevor A oder C greifen.
- **5** zeigt, wie viele Fragen durch Ausschluss leicht werden (B3).

## Wege

### A. Auswahl nach gemessener Trefferquote (umgesetzt)

`pickQuestions` zieht nicht mehr gleichverteilt, sondern gewichtet nach der Trefferquote der aktuellen **Fassung**, so dass eine Runde im Mittel 2/3 erwarten lässt. Ein Vorschlag für die drei Fragen einer Runde: eine aus dem Band „leicht“ (über 80 %), eine aus „mittel“ (55 bis 80 %), eine aus „schwer“ (unter 55 %). Fragen mit weniger als 20 Antworten gelten als „mittel“, damit neue Fragen weiter gespielt und gemessen werden.

- Trifft genau das Ziel „durchschnittlicher Spieler bei 2/3“. Starke Spieler liegen darüber, schwache darunter.
- Kleine Änderung: `pickQuestions` bekommt die Trefferquote je Frage aus dem Pool (eine Abfrage mehr beim Wählen der Kategorie), die Regeln bleiben in core und lassen sich mit festem Zufall testen.
- Schwierigkeit pro Runde bleibt abwechslungsreich, keine Runde besteht nur aus schweren Fragen.
- Grenze: Hat eine Kategorie kaum schwere Fragen, fällt der Platz auf das nächstleichtere Band zurück. Abfrage 4 zeigt, wie oft das passiert.
- Die Grenzen der Bänder gehören in `settings`, damit sie sich nach den ersten Wochen nachjustieren lassen, ohne neu zu deployen.

### B. Regeln und Inhalt (einzeln, je nach Messung)

1. ~~**Kategoriewahl entschärfen.**~~ Verworfen, ändert das Spielgefühl. Statt drei nur zwei Kategorien anbieten (`categoryChoices = 2`), oder der Gegner stellt das Angebot. Wirkt sofort und für alle, verändert aber das Spielgefühl. Nur wenn Abfrage 1 einen deutlichen Wählervorteil zeigt.
2. ~~**Zeitlimit 20 s → 15 s.**~~ Verworfen, ändert das Spielgefühl. Nur wenn Abfrage 2 Nachschlagen nahelegt. Bestraft sonst langsame Leser und Spieler am Handy, ohne die Fragen schwerer zu machen.
3. **Tote falsche Antworten ersetzen.** Fassungen mit einer falschen Antwort unter 3 % im Admin-Bereich markieren (wie „falsche Antwort beliebter“) und als **Korrektur** überarbeiten lassen. Macht Fragen echt schwerer, kostet aber redaktionelle Arbeit.
4. **Schwerere Fragen in den Pool.** Wenn Abfrage 4 einen zu leichten Pool zeigt: gezielt schwere Fragen importieren oder einreichen lassen.
5. **Kleine Kategorien auffüllen.** Deutsch Essen (94), Politik (150) und Film (184) wiederholen sich für Vielspieler zuerst. Nur wenn Abfrage 3 einen spürbaren Gedächtniseffekt zeigt.

### C. Anpassen an die Spielstärke (später, falls nötig)

Jede Fassung bekommt eine eigene Wertung, jeder Spieler eine Wissenswertung, beide verändert durch jede Antwort wie eine Partie Spieler gegen Frage (Elo-Verfahren, wie es adaptive Lernplattformen nutzen). Mit Rateanteil bei vier Antworten:

`P(richtig) = 0,25 + 0,75 · 1 / (1 + 10^((Fragenwertung − Spielerwertung) / 400))`

Für P = 2/3 muss die Frage etwa 40 Punkte unter der Wertung des Paares liegen. Die Auswahl zieht Fragen um diesen Wert, gemischt wie in A.

- Bringt **jeden** Spieler in die Nähe von 2/3, nicht nur den durchschnittlichen. Lohnt sich, wenn der Admin-Bereich eine breite Streuung zeigt (mittlere Hälfte der Spieler weiter als etwa 20 Punkte auseinander).
- Beide Spieler einer **Runde** beantworten dieselben Fragen. Ziel ist der Mittelwert beider; bei großem Abstand in **Freundespartien** liegt der Schwächere unter 2/3.
- Die Spielstärke **Elo** misst Siege, nicht Wissen, und taugt nicht als Spielerwertung. Es braucht eine zweite Wertung pro Spieler, also einen neuen Begriff im Glossar, und eine Erklärung, warum es zwei gibt.
- Lässt sich aus dem Antwortprotokoll rückwirkend berechnen, also ohne Kaltstart für die vorhandenen Fragen.
- Deutlich mehr Aufwand als A: Wertungen speichern und bei jeder Antwort fortschreiben, Unsicherheit neuer Fragen abbilden, mehr Tests.

## Empfehlung

1. **Jetzt:** nichts am Spiel ändern, ein bis zwei Wochen messen (Kennzahl im Admin-Bereich, Abfragen oben).
2. **Danach:** Weg A umsetzen, mit Bändern in `settings`. Zielt direkt auf den durchschnittlichen Spieler und ist in kleinen Schritten nachjustierbar.
3. **Parallel, je nach Messung:** B3 und B4, wenn der Pool zu leicht ist; B5 bei deutlichem Gedächtniseffekt.
4. **Später, falls die Streuung groß ist:** Weg C.

## Entscheidungen

- **Nur die Fragenauswahl steuert** (Weg A). Das Spielgefühl bleibt: keine Änderung an Kategoriewahl, Zeitlimit oder Antwortzahl, also kein B1 und kein B2.
- **Mischung einer Runde:** eine leichte, eine mittlere, eine schwere Frage.
- **Freundespartien** werden genauso zusammengestellt wie **Zufallspartien**.
- **Sehr leichte Fragen bleiben** im Spiel mit normalem Gewicht im Band „leicht“; B4 heißt damit nur noch, schwere Fragen hinzuzufügen.

## Umsetzung

- `bandOf` und `fallbackOrder` in `packages/core/src/balancing.ts`, die Auswahl in `pickQuestions` (`packages/core/src/selection.ts`): Plätze schwer und leicht werden zuerst besetzt, weil diese Bänder knapp sind; jeder Platz nimmt eine ungesehene Frage aus seinem Band, dann eine ungesehene aus dem Nachbarband Richtung 2/3, erst danach eine gesehene. Die drei Fragen kommen in zufälliger Reihenfolge.
- Grenzen: `settings`, Schlüssel `balancing`, Standard `{"easyAbove": 0.8, "hardBelow": 0.55}`. Mindestmenge an Antworten: `minAnswers` aus dem Schlüssel `stats` (Standard 20), dieselbe wie für die Bewertung im Admin-Bereich.
- Damit die Auswahl beim Wählen der Kategorie nicht das ganze Antwortprotokoll zählen muss, führt `answer_tallies` (Migration 0015) je Fassung die Zahl der Antworten und richtigen Antworten. Das Statement, das eine Antwort ins Protokoll schreibt, zählt sie im selben Zug mit.
- Solange kaum Fragen genug Antworten haben, sind fast alle mittel, und die Auswahl verhält sich wie vorher (zufällig, ungesehene zuerst). Die Steuerung setzt mit den Daten schrittweise ein.
- Nachjustieren: Liegt die mittlere Trefferquote im Admin-Bereich nach einigen Wochen noch über dem Ziel, die Grenzen in `balancing` senken (z. B. `hardBelow` 0,5); fehlen schwere Fragen, zeigt das Abfrage 4.
