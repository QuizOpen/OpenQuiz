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
- `unclear-decisions.txt`: Kategorie oder Streichung je Kandidat der fünf Quellen von `unclear_build.py`, dazu
  Korrekturen (Format im Dateikopf).
- `unclear-umlaute.txt`: Wortpaare, die in den Fragen von GerritKainz Umlaute und ß wiederherstellen.
- `obmanns-tausch.txt`: Fragen, die eine Formulierung aus „Obmanns Kinder“ ersetzt; `swap.py` entfernt sie.
- `veraltet.txt`: Fragen zu Ereignissen vor 1980, die kein Allgemeinwissen sind (Sprache|Text); `retire.py` entfernt sie.

Die übrigen redaktionellen Entscheidungen stehen direkt in den Skripten (`own_build.py`, `lc_build.py`,
`wd_build.py`, `wd_review_de.py`, `quiz_build.py`; Korrekturen an einzelnen Antworten: `FIX` in `opentdb_build.py` und
`otqa_build.py`). Wer eine erzeugte Datei in `data/questions/` von Hand ändert, trägt die Änderung auch dort bzw. in
`data/` nach.

## Ablauf

```bash
# Quelldaten (einmalig)
scripts/questions/fetch_opentdb.sh $DL/opentdb                 # Open Trivia DB, mit Pausen wegen Rate-Limit
python3 -I scripts/questions/wd_fetch.py $DL/wdq               # Wikidata-Abfragen
# LearnClash: aus github.com/Pluxia-GmbH/learnclash-open-trivia die de/index.html als de.html und die index.html als
# en.html nach $DL/lc
python3 -I scripts/questions/lc_extract.py $DL/lc
# nicoruti/quizfragen: aus src/main/resources/ die aggregated.json, wwmQuestions.json und wwm.csv nach $DL/nico
python3 -I scripts/questions/nico_parse.py $DL/nico
# OpenTriviaQA: Inhalt des Ordners categories/ aus github.com/uberspot/OpenTriviaQA nach $DL/otqa, jede Datei mit der
# Endung .txt
scripts/questions/fetch_unclear.sh $DL/unclear                 # fünf Quellen mit unklarer Lizenz, feste Commits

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
# vergleicht mit den deutschen Dateien in data/questions, die also schon vorhanden sein müssen
python3 -I scripts/questions/unclear_build.py build $DL/unclear data/questions $OUT

# Dubletten gegenüber den Startdateien und zwischen den Dateien entfernen, nach data/questions schreiben
python3 -I scripts/questions/assemble.py $OUT data/questions
# Zuletzt, auch nach quiz_build.py: durch „Obmanns Kinder“ ersetzte Fragen entfernen
python3 -I scripts/questions/swap.py data/questions
# Danach: Fragen zu alten Ereignissen entfernen (data/veraltet.txt; die Migration 0036 enthält dieselbe Liste: retire.py --sql)
python3 -I scripts/questions/retire.py data/questions
```

`food_build.py <data/questions>` erzeugt `de-food.json` und `en-food.json` (Cocktails, Bier, Käse, Wein, Kaffee, Küche, regionale Namen) und
lässt weg, was es in einer anderen Datei schon gibt.

`sport_build.py <data/questions>` erzeugt ebenso `de-sport.json` und `en-sport.json` (Regeln, Maße, Begriffe, Trophäen,
Stadien, Sportlerinnen und Sportler). Prüfen, Dublettensuche und Schreiben teilt es sich mit `food_build.py` in
`own_common.py`.

`politik_build.py <data/questions>` erzeugt ebenso `de-politik.json` und `en-politik.json` (Grundgesetz, Staatsorgane, EU,
internationale Organisationen, politische Begriffe, Bürgerrechtsbewegungen). `politik_build.py verify <ablage>` lädt zu
jeder Frage ihren Wikipedia-Artikel und zeigt die Fundstelle der Lösung; „FEHLT“ wird von Hand geprüft. Die Migration
`0061_politics_questions.sql` enthält den ersten Stand.

`popkultur_build.py <data/questions>` erzeugt `de-popkultur.json` und `en-popkultur.json` (Memes, Trends, Kultsprüche,
Werbung, Jugendwörter) nach demselben Muster.

`order_build.py <cache> <data/questions>` erzeugt `de-order.json` und `en-order.json` (**Reihenfolge-Fragen**) aus Wikidata und, für
Tiergewichte, aus EltonTraits 1.0 (CC0, wird nach `<cache>` geladen); die Themen samt Namen, die abweichen, stehen in `order_data.py`. `<cache>` hält die Abfrageergebnisse, `--table` zeigt die
Werte zum Gegenlesen. Aufruf mit `python3 -B`, damit kein `__pycache__` entsteht.

`quiz_build.py <data/questions>` erzeugt `de-quiz.json` und `en-quiz.json` aus Tabellen im Skript (Nachbarländer werden gegen
Nachbarlisten geprüft, Dubletten gegenüber allen anderen Dateien entfernt und angezeigt). Es braucht die übrigen Dateien im Zielordner.

`picture_build.py` erzeugt die Kategorie „Bilderrätsel“: `de-bilder.json`, `en-bilder.json` und die Bilder in
`data/images`. Länder, ähnliche Flaggen und Alternativtexte stehen in `data/bilderraetsel.txt`. Es braucht Pillow und
läuft in zwei Schritten; die Vorlagen liegen in einem eigenen Ordner:

```bash
alias pb='uv run --no-project --with pillow==11.3.0 python -I scripts/questions/picture_build.py'
pb fetch $DL/bilder
pb build $DL/bilder data
```

Mit Pillow 12.1.1 sehen die Bilder gleich aus, ein Teil der Dateien ist aber anders kodiert und heißt dann anders.

Flaggen ändern sich auf Commons, die Bilder bekommen dann neue Namen. Eine neue Instanz lädt die neuen Dateien,
bestehende brauchen eine neue Migration (das dritte Argument von `build` schreibt die SQL-Datei für den ersten Stand,
`0044_picture_puzzles.sql`; eine eingespielte Migration wird nie geändert).

`picture_more_build.py` ergänzt das Bilderrätsel um Wappen, Markenlogos, Kunstwerke und Stadtpläne
(`{de,en}-{wappen,logos,gemaelde,stadtplaene}.json`). Was aufgenommen wird, steht in `data/{wappen,logos,gemaelde,stadtplaene}.txt`
([ADR 0009](../../docs/adr/0009-wappen-und-markenlogos.md)); die Stadtpläne zeichnet `city_map.py` aus Daten der
Overpass-API. Ob ein Kunstwerk nach seinem Titel oder nach dem Urheber fragt, steht in `data/gemaelde.txt`; `build`
bricht ab, wenn nicht 60 % nach dem Titel fragen, `fetch`, wenn ein Titel nicht so
auf Wikidata oder als Artikel in der Wikipedia geführt wird. Es braucht Pillow und Shapely:

```bash
alias pm='uv run --no-project --with pillow==12.1.1 --with shapely==2.1.2 python -I scripts/questions/picture_more_build.py'
pm fetch $DL/mehr-bilder
pm build $DL/mehr-bilder data
```

Kunstwerke, deren Urheber noch keine 70 Jahre tot sind, lehnt `fetch` ab. Das dritte Argument von `build` schrieb
`0048_more_picture_puzzles.sql`; wie bei den Flaggen braucht jede spätere Änderung eine neue Migration (die Umstellung auf
Titelfragen: `0054_painting_titles.sql`).

`estimate_build.py` erzeugt die Kategorie „Schätzen“ (`de-schaetzen.json`, `en-schaetzen.json`) aus der Tabelle
`data/schaetzen.txt`. Die Grenzen des Reglers berechnet es aus Spannweite und Fragetext, sodass die Lösung zwischen
5 und 95 % liegt, die Grenzen nicht verraten, auf welcher Seite (docs/fragetypen.md), und ein erneuter Lauf nichts
verschiebt:

```bash
python3 -I scripts/questions/estimate_build.py verify $DL/schaetzen   # zeigt, wo jeder Wert in seinem Artikel steht
python3 -I scripts/questions/estimate_build.py build data
```

`verify` findet nur Zahlen, die so im Quelltext stehen; wo es „FEHLT“ meldet oder die Fundstelle nicht passt, wird der
Artikel von Hand geprüft. Das dritte Argument von `build` hat die Migration `0051_estimate_questions.sql` geschrieben;
eine eingespielte Migration wird nie geändert, spätere Änderungen brauchen eine neue (die neuen Reglergrenzen:
`0059_estimate_bounds.sql`).

`zoom_build.py` erzeugt die Kategorie „Zoom“: `de-zoom.json`, `en-zoom.json` und die Fotos in `data/images`. Die Motive
stehen in `data/zoom.txt`, je Zeile Gruppe, deutscher und englischer Name, Fundstelle (Titel in der englischen Wikipedia,
dessen Titelbild genommen wird, oder `File:…` auf Commons) und Startpunkt. Ein Motiv ohne Startpunkt wird selbst nicht
gefragt. Die falschen Antworten sehen der Lösung ähnlich: Welche Motive sich verwechseln lassen, steht in
`data/zoom_similar.txt`. Wer dort etwas ändert, zieht sie mit `answers` neu, ohne die Fotos anzufassen. Die übrigen
Befehle brauchen Pillow:

```bash
python3 -I scripts/questions/zoom_build.py fetch $DL/zoom          # lädt Vorlagen und Urheberangaben, nennt Verworfenes
python3 -I scripts/questions/zoom_build.py sheet $DL/zoom $OUT     # Übersichtsblätter mit Raster, um Startpunkte zu setzen
python3 -I scripts/questions/zoom_build.py sheet $DL/zoom $OUT start   # dieselben Blätter mit dem Startausschnitt
python3 -I scripts/questions/zoom_build.py build $DL/zoom data
python3 -I scripts/questions/zoom_build.py answers data            # nur die falschen Antworten neu
```

Titelbilder wechseln, ein neuer Lauf kann also andere Fotos bringen: Startpunkte danach prüfen. Das dritte Argument von
`build` schreibt die SQL-Datei für den ersten Stand, `0053_zoom_category.sql`; eine eingespielte Migration wird nie
geändert.

`compare_build.py <ablage> <data/questions>` erzeugt `de-compare.json` und `en-compare.json`: Reihenfolge, Schätzen und
höher oder tiefer. Die Themen stehen in `compare_data.py` (Einträge als Titel der englischen Wikipedia), Jahre und Zahlen
fragt das Skript bei Wikidata ab und legt sie in der Ablage ab. Mit denselben abgelegten Daten entstehen dieselben
Dateien; neu abgefragt können sich Werte und damit Fragen ändern. Regeln für die falschen Antworten: bei Reihenfolge
mindestens drei Jahre Abstand (Gemälde fünf, Amtsantritte und Beitritte eins), bei höher oder tiefer mindestens 10 %
(Einwohner 25 %). Jedes Thema ergibt eine Frage je Richtung, weil der Fragetext eindeutig sein muss. Neue Fragen nach
der Migration `0042_compare_questions.sql` erreichen bestehende Instanzen nur über eine weitere.

`near_dupes.py <datei> <andere dateien…>` listet inhaltliche Dubletten (gleiche richtige Antwort, ähnlicher
Fragetext) in deutschen Dateien; so sind `opentdb-de-drop.txt` und `opentriviaqa-de-drop.txt` entstanden.

`unclear_build.py list <quellordner> <data/questions>` zeigt die Kandidaten mit ihren IDs und markiert mit `≈`
Verdachtsfälle auf Dubletten. Die IDs sind Positionen in den fest gepinnten Quelldateien.

## Was ein neuer Lauf trifft

Mit denselben Quelldaten wie beim ersten Lauf entstehen die Dateien in `data/questions/` und die Bilder in
`data/images` bytegleich; nur `en-wikidata.json` endet im Repo ohne den Zeilenumbruch, den `assemble.py` anhängt. Die
Quelldaten liegen aber nicht im Repo, und nicht alle lassen sich wieder so laden (Stand 26.12.2026):

- **Open Trivia DB** liefert dieselben Fragen in zufälliger Reihenfolge: `en-opentdb.json` ist anders sortiert.
- **Wikidata** (`wd_fetch.py`) hat sich geändert, `de-wikidata.json` und `en-wikidata.json` bekommen andere Fragen und
  falsche Antworten. Die Indizes in `wd_review_de.py` treffen dann andere Fragen; das Skript bricht nur ab, wenn sich
  die Anzahl ändert. Diese beiden Dateien nicht aus neu abgefragten Daten überschreiben. `otqa_dedupe.py` vergleicht
  dann besser mit `data/questions/en-wikidata.json`, sonst fallen auch in `en-opentriviaqa.json` Fragen weg.
- **`compare_build.py`** ist nur mit den abgelegten Abfragen bytegleich; neu abgefragt ändern sich einzelne Fragen.
- **`zoom_build.py fetch`** und **`picture_more_build.py fetch`** holen den heutigen Stand von Commons, Wikipedia und
  OpenStreetMap. Fotos, Stadtpläne und damit Dateinamen können sich dann ändern.
- Die übrigen Quellen sind unverändert oder auf feste Commits gepinnt. Ändern sich die Dateien von nicoruti/quizfragen,
  müssen die Entscheidungen in `quizfragen-decisions.txt` neu zugeordnet werden.
