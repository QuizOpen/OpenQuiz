# Fragen-Generatoren

Diese Skripte erzeugen die Zusatzdateien in `data/questions/` (siehe dortige README). Sie brauchen nur
Python 3 ohne weitere Pakete. Heruntergeladene Quelldaten liegen nicht im Repo: Sie kommen in einen eigenen
Ordner (unten `DL`), die Ausgabe in einen weiteren (`OUT`); erst `assemble.py` schreibt nach `data/questions/`.

Von Hand erarbeitete Eingaben liegen in `data/`:

- `opentdb-de.txt`: geprüfte deutsche Übersetzungen der Open-Trivia-DB-Fragen
  (`nr|kategorie|e/m/h|frage|richtig|falsch1;falsch2;falsch3`).
- `opentdb-de-drop.txt`: übersetzte Fragen, die inhaltlich schon in anderen deutschen Dateien stehen.
- `opentriviaqa-de.txt`: geprüfte deutsche Übersetzungen ausgewählter OpenTriviaQA-Fragen (gleiches Format; die
  Nummer ist der Index in `en-opentriviaqa.json`), dazu `opentriviaqa-de-drop.txt` für inhaltliche Dubletten.
- `quizfragen-decisions.txt`: Prüfentscheidungen zu den Fragen aus nicoruti/quizfragen (Index in `all.json`).

Die übrigen redaktionellen Entscheidungen stehen direkt in den Skripten (`own_build.py`, `lc_build.py`,
`wd_build.py`, `wd_review_de.py`).

## Ablauf

```bash
# Quelldaten (einmalig)
scripts/questions/fetch_opentdb.sh $DL/opentdb                 # Open Trivia DB, mit Pausen wegen Rate-Limit
python3 -I scripts/questions/wd_fetch.py $DL/wdq               # Wikidata-Abfragen
# LearnClash: de.html und en.html aus github.com/Pluxia-GmbH/learnclash-open-trivia nach $DL/lc
python3 -I scripts/questions/lc_extract.py $DL/lc
# nicoruti/quizfragen: aggregated.json, wwmQuestions.json, wwm.csv nach $DL/nico
python3 -I scripts/questions/nico_parse.py $DL/nico
# OpenTriviaQA: Inhalt des Ordners categories/ aus github.com/uberspot/OpenTriviaQA nach $DL/otqa

# Dateien erzeugen
python3 -I scripts/questions/own_build.py $OUT
python3 -I scripts/questions/lc_build.py $DL/lc $OUT
python3 -I scripts/questions/wd_build.py $DL/wdq $OUT
python3 -I scripts/questions/wd_review_de.py $OUT/de-wikidata.json
python3 -I scripts/questions/opentdb_build.py $DL/opentdb $OUT
python3 -I scripts/questions/tdb_de_build.py $OUT
python3 -I scripts/questions/otqa_de_build.py $OUT
python3 -I scripts/questions/nico_build.py $DL/nico $OUT
python3 -I scripts/questions/otqa_build.py $DL/otqa $OUT
python3 -I scripts/questions/otqa_dedupe.py $OUT/en-opentriviaqa.json data/questions/en-seed.json \
  $OUT/en-extra.json $OUT/en-learnclash.json $OUT/en-wikidata.json $OUT/en-opentdb.json

# Dubletten gegenüber den Startdateien und zwischen den Dateien entfernen, nach data/questions schreiben
python3 -I scripts/questions/assemble.py $OUT data/questions
```

`quiz_build.py <data/questions>` erzeugt `de-quiz.json` und `en-quiz.json` aus Tabellen im Skript (Nachbarländer werden gegen
Nachbarlisten geprüft, Dubletten gegenüber allen anderen Dateien entfernt und angezeigt). Es braucht die übrigen Dateien im Zielordner.

`near_dupes.py <datei> <andere dateien…>` listet inhaltliche Dubletten (gleiche richtige Antwort, ähnlicher
Fragetext) in deutschen Dateien; so sind `opentdb-de-drop.txt` und `opentriviaqa-de-drop.txt` entstanden.

Mit den Quelldaten vom 07.12.2026 erzeugt dieser Ablauf die Dateien in `data/questions/` bytegleich. Ändern sich
die Quellen, verschieben sich die Indizes in `wd_review_de.py` und `quizfragen-decisions.txt`; das Skript
bricht dann mit einem Hinweis ab bzw. die Entscheidungen müssen neu zugeordnet werden.
