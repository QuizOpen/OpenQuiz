# Fragen-Dateien

Fragen werden als JSON importiert (`npm run import-questions -w @openquiz/api -- <datei> [--approve]`).

```json
{
  "language": "de",
  "source": "Name der Quelle",
  "license": "CC BY-SA 4.0",
  "questions": [
    { "category": "geografie", "text": "Frage?", "correct": "Richtig", "wrong": ["A", "B", "C"] }
  ]
}
```

- `category` muss eine vorhandene Kategorie-ID sein (siehe Migration `0004_seed_categories.sql`).
- Die Reihenfolge der Antworten wird beim Import (stabil) gemischt.
- Ohne `--approve` sind Fragen „ungeprüft“ und kommen erst nach Freigabe (Admin-Bereich) ins Spiel.
  Importe aus fremden Quellen (z. B. Open Trivia DB, CC BY-SA 4.0, oder KI-Entwürfe) sollten immer so geladen
  und vor der Freigabe geprüft werden; `source` und `license` landen als Lizenzhinweis in der Frageversion.
- `language` legt die Sprache fest (`de` oder `en`). Fragen werden nur in Partien derselben Sprache gestellt.
- `de-seed.json` enthält 119 eigene Startfragen (10 je Kategorie, Natur 9) unter CC BY-SA 4.0.
- `en-seed.json` enthält 120 englische Startfragen (10 je Kategorie) unter CC BY-SA 4.0: überwiegend Übersetzungen
  der deutschen Fragen; Deutschland-spezifische Fragen sind durch international bekannte ersetzt.

## Bildfragen

Fragen einer Kategorie mit Fragetyp `image` oder `zoom` haben zusätzlich `image`, alle anderen nie:

```json
{
  "category": "<Bilderkategorie>", "text": "Welches Land hat diese Flagge?", "correct": "…", "wrong": ["…", "…", "…"],
  "image": {
    "file": "<32 Hex-Zeichen>.webp", "alt": "Flagge mit drei senkrechten Streifen", "width": 640, "height": 427,
    "license": "CC BY-SA 4.0", "author": "Name", "title": "Titel der Vorlage",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:…", "modified": true
  }
}
```

`file`, `alt`, `width`, `height` und `license` sind Pflicht, `author` bei allen Lizenzen außer `PD` und `CC0 1.0`.
Zoomfragen haben außerdem `focus`: `[x, y]` als Anteil von Breite und Höhe, dort beginnt der
Ausschnitt. `alt` darf die richtige Antwort nicht nennen. Doppelt ist eine Frage nur bei gleichem Text und gleichem Bild. Regeln für
die Datei selbst: [../images/README.md](../images/README.md).

`de-bilder.json` und `en-bilder.json` sind die Kategorie „Bilderrätsel“: je 127 Flaggen (die 100 bevölkerungsreichsten
Staaten nach Weltbank 2024 samt Taiwan und alle in Europa) und 120 Umrisse (alle Staaten ab 100.000 km² und 15 kleinere mit markanter Form). Bestehende
Instanzen bekommen sie mit der Migration `0044_picture_puzzles.sql`.

Zur selben Kategorie gehören `{de,en}-wappen.json` (36), `-logos.json` (103), `-gemaelde.json` (83 Kunstwerke) und
`-stadtplaene.json` (46), erzeugt mit `scripts/questions/picture_more_build.py`; Migration
`0048_more_picture_puzzles.sql`. Von den Kunstwerken fragen 60 % nach dem Titel und die übrigen nach dem Urheber;
bestehende Instanzen stellt `0054_painting_titles.sql` um.

`de-zoom.json` und `en-zoom.json` sind die Kategorie „Zoom“, je ein Foto pro Frage. Bestehende Instanzen bekommen sie mit
der Migration `0053_zoom_category.sql`.

## Reihenfolge-Fragen

Fragen einer Kategorie mit Fragetyp `order` haben statt `correct` und `wrong` die vier Einträge in der richtigen Folge
und je Eintrag den Wert, nach dem sortiert wird; die Auflösung zeigt ihn. `source` nennt, woher er stammt:

```json
{ "category": "reihenfolge", "text": "Sortiere die Filme nach Erscheinungsjahr, den ältesten zuerst.",
  "order": ["Der weiße Hai", "Alien", "E.T.", "Titanic"], "values": ["1975", "1979", "1982", "1997"],
  "source": "Wikidata (https://www.wikidata.org)" }
```

Ein Eintrag hat höchstens 100 Zeichen (auf dem Handy passen rund 30), ein Wert höchstens 30. Doppelt ist eine Frage nur
bei gleichem Text und gleichen Einträgen.

## Schätzfragen

Fragen einer Kategorie mit Fragetyp `estimate` haben statt `correct` und `wrong` das Feld `estimate`, alle anderen nie:

```json
{
  "category": "schaetzen", "text": "Wie viele Knochen hat …?", "source": "https://en.wikipedia.org/wiki/…",
  "estimate": { "target": 206, "min": 80, "max": 380, "step": 2, "unit": "Knochen" }
}
```

`target` ist der richtige Wert, `min` und `max` sind die Grenzen des Reglers, `unit` ist `null` bei Jahreszahlen und
reinen Zahlen. Der Regler braucht 10 bis 1000 ganze Schritte. Die Lösung soll nicht regelmäßig in der Mitte liegen.

`de-schaetzen.json` und `en-schaetzen.json` sind die Kategorie „Schätzen“, mit denselben Werten in beiden Sprachen.
Bestehende Instanzen bekommen sie mit der Migration `0051_estimate_questions.sql`, die heutigen Reglergrenzen mit
`0059_estimate_bounds.sql`.

## Erstbefüllung

Startet die App mit einer leeren Datenbank, importiert sie alle Dateien in diesem Ordner, freigegeben (siehe
`docs/deploy.md`). Bestehende Datenbanken bleiben unverändert; neue Dateien kommen dort per `import-questions` dazu.
Eine Ausnahme sind `de-quiz.json` und `en-quiz.json`: Sie spielt die Migration `0019_quiz_questions.sql` beim Deployment
auf bestehenden Instanzen ein (freigegeben, ohne Dubletten). Dieselbe Migration ersetzt die falschen Antworten der
Landeshauptstadt-Fragen aus `de-wikidata.json` und `en-wikidata.json`, solange niemand sie von Hand geändert hat. Die
Migration ist eine Momentaufnahme; spätere Änderungen an den JSON-Dateien erreichen bestehende Instanzen nur über eine neue.
Eine solche ist `0025_obmanns_wording.sql`: Wo „Obmanns Kinder“ dieselbe Frage besser formuliert, bekommt die vorhandene
Frage diese Fassung (Liste: `scripts/questions/data/obmanns-tausch.txt`). Die eigenen Fragen aus `de-seed.json` und
`de-quiz.json` bleiben dabei bis auf zwei unverändert.
Ebenso spielt `0026_food_questions.sql` die Fragen aus `de-food.json` und `en-food.json` ein, und
`0034_sport_questions.sql` die aus `de-sport.json` und `en-sport.json`, `0042_compare_questions.sql` die aus
`de-compare.json` und `en-compare.json`, `0047_order_questions.sql` die aus `de-order.json` und `en-order.json`,
`0061_politics_questions.sql` die aus `de-politik.json` und `en-politik.json` und `0062_popkultur_questions.sql` die aus
`de-popkultur.json` und `en-popkultur.json`.

## Zusätzliche Fragen

Jede Frage trägt ihre Quelle im Feld `source`.

| Datei | Fragen | Quelle | Lizenz |
| --- | --- | --- | --- |
| `de-extra.json` / `en-extra.json` | 140 / 166 | Eigene Fragen (Schwerpunkt Deutschland/DACH, Olympia, Fußball-WM), Fakten anhand Wikipedia geprüft | CC BY-SA 4.0 |
| `de-quiz.json` / `en-quiz.json` | 436 / 394 | Eigene Fragen nach festen Mustern (Nachbarländer und Landgrenzen, fehlende Hauptstädte, Elementsymbole und -namen, Regie, „In welchem Film nicht?“, Interpreten, Erscheinungsjahre, Autoren, „Welches Buch nicht?“, Erfinder, Herkunft von Speisen und Instrumenten, Rekorde und Flüsse, Tierfakten, Amtssprachen, Serienhauptrollen), gegen vorhandene Fragen auf Dubletten geprüft; erzeugt mit `scripts/questions/quiz_build.py` | CC BY-SA 4.0 |
| `de-food.json` / `en-food.json` | 128 / 112 | Eigene Fragen zu Essen und Trinken (Cocktails und Zutaten, Biermarken und Bierwissen, Käse, Wein, Kaffee, Küchenbegriffe, Saucen, regionale Namen in Deutschland, Österreich und der Schweiz – diese nur deutsch), erzeugt mit `scripts/questions/food_build.py` | CC BY-SA 4.0 |
| `de-popkultur.json` / `en-popkultur.json` | 88 / 62 | Eigene Fragen zu Internet-Memes, viralen Trends, Games, Serien und Netzsprache, dazu nur deutsch Kultsprüche, Fernsehen, Werbung und Jugendwörter (Kategorien Kunst & Kultur, Politik & Gesellschaft, Film & TV); erzeugt mit `scripts/questions/popkultur_build.py` | CC BY-SA 4.0 |
| `de-sport.json` / `en-sport.json` | 319 / 230 | Eigene Sportfragen (Mannschaftsgrößen, Zählweise, Spielzeiten, Maße und Gewichte, Begriffe, Ursprung, Trophäen, Stadien, Rennstrecken, Vereinsspitznamen – diese überwiegend nur deutsch –, Sportlerinnen und Sportler), ohne Austragungsorte Olympischer Spiele und ohne Sieger und Gastgeber der Fußball-WM der Männer; erzeugt mit `scripts/questions/sport_build.py` | CC BY-SA 4.0 |
| `de-politik.json` / `en-politik.json` | 133 / 88 | Eigene Fragen zu Politik & Gesellschaft (Grundgesetz, Staatsorgane und Behörden, Soziales, EU und internationale Organisationen, Parlamente anderer Länder, politische Begriffe, Bürgerrechtsbewegungen), ohne Amtsinhaber und andere Angaben, die sich bald ändern; Fakten mit der [Wikipedia](https://de.wikipedia.org/) abgeglichen, erzeugt mit `scripts/questions/politik_build.py` | CC BY-SA 4.0 |
| `de-order.json` / `en-order.json` | 322 / 322 | Reihenfolge-Fragen aus [Wikidata](https://www.wikidata.org), Tiergewichte aus [EltonTraits 1.0](https://doi.org/10.6084/m9.figshare.c.3306933) (je zur Hälfte nach Jahreszahlen – Filme, Bücher, Spiele, Gemälde, Personen, Ereignisse, Bauwerke, Firmen, Kanzler, Präsidenten – und nach Größen – Höhen von Bergen und Bauwerken, Flächen von Ländern und Inseln, Einwohnerzahlen, Flusslängen, Filmlängen, Tiergewichte, Ordnungszahlen, Planeten, Lage von Städten), erzeugt mit `scripts/questions/order_build.py` | CC0 1.0 |
| `de-compare.json` / `en-compare.json` | 384 / 383 | Fragen zum Vergleichen und Schätzen (Was erschien zuerst? Wie hoch ist …? Welches Land hat die meisten Einwohner?), Themen ausgewählt, Jahre und Zahlen aus [Wikidata](https://www.wikidata.org) (Stand 22.12.2026); erzeugt mit `scripts/questions/compare_build.py` | CC0 1.0 |
| `de-learnclash.json` / `en-learnclash.json` | 51 / 69 | [LearnClash Open Trivia](https://github.com/Pluxia-GmbH/learnclash-open-trivia): kuratierte Auswahl, Antworten gekürzt, falsche Antworten ergänzt | CC BY 4.0 |
| `de-wikidata.json` / `en-wikidata.json` | 515 / 646 | Aus [Wikidata](https://www.wikidata.org) erzeugt (Hauptstädte, Währungen, Elemente, Romane, Gemälde, Opern, Filme, Monde, Berge, Welterbe, Literaturnobelpreis, Landeshauptstädte, Flüsse) | CC0 1.0 |
| `de-wappen.json`, `-logos.json`, `-gemaelde.json`, `-stadtplaene.json` (ebenso `en-`) | 268 / 268 | Eigene Bildfragen zu Wappen, Markenlogos und Kunstwerken ([Wikimedia Commons](https://commons.wikimedia.org/), [Wikidata](https://www.wikidata.org)) und Stadtplänen ([© OpenStreetMap](https://www.openstreetmap.org/copyright)) | Fragen CC BY-SA 4.0; Bilder gemeinfrei, einige Wappen CC BY-SA, Stadtpläne ODbL 1.0 |
| `de-bilder.json` / `en-bilder.json` | 247 / 247 | Eigene Bildfragen zu Flaggen ([Wikimedia Commons](https://commons.wikimedia.org/)) und Länderumrissen ([Natural Earth](https://www.naturalearthdata.com/), Grenzen in deutscher Sicht); Bilder gemeinfrei, erzeugt mit `scripts/questions/picture_build.py` | Fragen CC BY-SA 4.0, Bilder gemeinfrei |
| `de-schaetzen.json` / `en-schaetzen.json` | 280 / 280 | Eigene Schätzfragen (Körper, Tiere, Gewichte, Preise und Kosten, Technik, Sport, Kultur, Jahreszahlen), Werte mit der englischen [Wikipedia](https://en.wikipedia.org/) abgeglichen, Artikel je Frage in `source`; erzeugt mit `scripts/questions/estimate_build.py` | CC BY-SA 4.0 |
| `de-zoom.json` / `en-zoom.json` | 653 / 653 | Eigene Zoomfragen zu Fotos von [Wikimedia Commons](https://commons.wikimedia.org/) (Tiere, Bauwerke, Landschaften, Obst, Gemüse, Speisen, Pflanzen, Instrumente, Werkzeug, Dinge, Fahrzeuge), erzeugt mit `scripts/questions/zoom_build.py` | Fragen CC BY-SA 4.0, Fotos je Bild (PD, CC0, CC BY, CC BY-SA) |
| `en-opentdb.json` | 2349 | [Open Trivia Database](https://opentdb.com), nur geprüfte Fragen; ohne zeitabhängige, „All of the above“- und sehr spezielle Popkultur-Fragen | CC BY-SA 4.0 |
| `de-opentdb.json` | 1229 | Open Trivia Database, ins Deutsche übersetzt (deutsche Werktitel, metrische Einheiten) und für ein deutsches Publikum ausgewählt | CC BY-SA 4.0 |
| `de-quizfragen.json` | 477 | [nicoruti/quizfragen](https://github.com/nicoruti/quizfragen), gesammelt aus Wer-wird-Millionär-Nachbauten (Patrick-DE/OOT_WWM, PatrikLeg/WerWirdMillionaer); Schweizer Schreibweise angepasst, falsche Lösungen der Vorlage korrigiert | **unklar** (keine Lizenzangabe) |
| `en-opentriviaqa.json` | 9631 | [OpenTriviaQA](https://github.com/uberspot/OpenTriviaQA); ohne Musik/Film/TV, US-spezifische, zeitabhängige und Wahr/Falsch-Fragen | CC BY-SA 4.0 laut Repository, **Herkunft der Fragen unklar** |
| `de-opentriviaqa.json` | 2421 | OpenTriviaQA, ins Deutsche übersetzt (deutsche Titel und Namen), für ein deutsches Publikum ausgewählt; falsche Angaben der Vorlage korrigiert | CC BY-SA 4.0 laut Repository, **Herkunft der Fragen unklar** |
| `de-obmannskinder.json` | 1135 | [ThomasAchatz/obmanns-kinder](https://github.com/ThomasAchatz/obmanns-kinder), Fragenpakete aus den Datenbankmigrationen | **unklar** (keine Lizenzangabe) |
| `de-quizzie.json` | 606 | [bym0/quizzie](https://github.com/bym0/quizzie) | MIT laut README, **Herkunft der Fragen unklar** |
| `de-zepcon.json` | 219 | [Zepcon/quiz](https://github.com/Zepcon/quiz) | MIT laut Repository, **Herkunft der Fragen unklar** |
| `de-sp4c38.json` | 45 | [sp4c38/WerWirdMillionaer](https://github.com/sp4c38/WerWirdMillionaer), ein Wer-wird-Millionär-Nachbau | **unklar** (keine Lizenzangabe) |
| `de-gerritkainz.json` | 451 | [GerritKainz/wer_wird_millionaer](https://github.com/GerritKainz/wer_wird_millionaer); Umlaute wiederhergestellt | GPL-3.0 laut Repository, **Fragen offenbar aus der Fernsehsendung „Wer wird Millionär?“** |

Bereits in den Startdateien enthaltene Fragen und inhaltliche Dubletten zwischen den Dateien sind entfernt.
`packages/server/test/question-files.test.ts` prüft alle Dateien hier (Format, Kategorien, Dubletten je Sprache).
Die Dateien werden mit den Skripten in `scripts/questions/` erzeugt (Ablauf siehe dortige README).

### Entfernte Fragen zu alten Ereignissen

342 Fragen (64 deutsche, 278 englische) fehlen, weil sie nach Ereignissen vor 1980 fragen, die kein Allgemeinwissen sind:
Austragungsorte der Olympischen Spiele und Sieger und Gastgeber der Fußball-WM der Männer bis 1978 (außer Berlin 1936 und
München 1972 sowie den WM-Siegen 1954, 1966 und 1974), Meister, Rekorde und Einzelheiten alter Jahre aus
US-Baseball, -Football, -Basketball und Little League sowie weitere Sportereignisse. Die Liste steht in
`scripts/questions/data/veraltet.txt`; `scripts/questions/retire.py` entfernt sie aus den Dateien, und Migration
`0036_retire_outdated_questions.sql` setzt die Fragen auf bestehenden Instanzen auf „removed“. Beides läuft zuletzt,
auch nach einem Neuerzeugen der Dateien.

### Redaktionelle Prüfung der deutschen Fragen

Die deutschen Dateien sind darauf geprüft, ob sie für Menschen in Deutschland verständlich und beantwortbar sind:
Fragen zu US-Sport, US-Fernsehen, US-Politik und sehr spezieller Popkultur sind entfernt, ebenso zeitabhängige,
mehrdeutige und Scherzfragen. Wikidata-Fragen zu Hauptstädten und Währungen von Kleinststaaten, entlegenen
Monden, Opern und Welterbestätten sind entfernt; Namen stehen in gebräuchlicher Form
(„Leo Tolstoi“ statt „Lew Nikolajewitsch Tolstoi“). Bei den übersetzten OpenTriviaQA-Fragen sind
zusätzlich Fragen zu US-Bundesstaaten, Wortspiele, die nur auf Englisch funktionieren, und veraltete Angaben
entfernt; fehlerhafte Angaben der Vorlage sind korrigiert oder die Frage ist entfernt.

Die Dateien `de-obmannskinder.json`, `de-quizzie.json`, `de-zepcon.json`, `de-sp4c38.json` und `de-gerritkainz.json`
sind auf Dubletten und Richtigkeit durchgesehen und den Kategorien zugeordnet. Die Richtigkeit wurde nach Allgemeinwissen
beurteilt, nicht Frage für Frage an Quellen belegt. Die beiden Wer-wird-Millionär-Sammlungen enthalten weiterhin leichte
Fragen mit Wortwitz und absichtlich albernen falschen Antworten.

### Quellen mit unklarer Lizenz

`de-quizfragen.json`, `en-opentriviaqa.json`, `de-opentriviaqa.json`, `de-obmannskinder.json`, `de-quizzie.json`,
`de-zepcon.json`, `de-sp4c38.json` und `de-gerritkainz.json` stammen aus Sammlungen, deren Rechtelage nicht geklärt ist
(siehe Spalte „Lizenz“; der Hinweis steht auch in jeder importierten Frageversion).
