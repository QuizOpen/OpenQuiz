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
`0034_sport_questions.sql` die aus `de-sport.json` und `en-sport.json`.

## Zusätzliche Fragen

Jede Frage trägt ihre Quelle im Feld `source`.

| Datei | Fragen | Quelle | Lizenz |
| --- | --- | --- | --- |
| `de-extra.json` / `en-extra.json` | 174 / 199 | Eigene Fragen (Schwerpunkt Deutschland/DACH, Olympia, Fußball-WM), Fakten anhand Wikipedia geprüft | CC BY-SA 4.0 |
| `de-quiz.json` / `en-quiz.json` | 436 / 394 | Eigene Fragen nach festen Mustern (Nachbarländer und Landgrenzen, fehlende Hauptstädte, Elementsymbole und -namen, Regie, „In welchem Film nicht?“, Interpreten, Erscheinungsjahre, Autoren, „Welches Buch nicht?“, Erfinder, Herkunft von Speisen und Instrumenten, Rekorde und Flüsse, Tierfakten, Amtssprachen, Serienhauptrollen), gegen vorhandene Fragen auf Dubletten geprüft; erzeugt mit `scripts/questions/quiz_build.py` | CC BY-SA 4.0 |
| `de-food.json` / `en-food.json` | 128 / 112 | Eigene Fragen zu Essen und Trinken (Cocktails und Zutaten, Biermarken und Bierwissen, Käse, Wein, Kaffee, Küchenbegriffe, Saucen, regionale Namen in Deutschland, Österreich und der Schweiz – diese nur deutsch), erzeugt mit `scripts/questions/food_build.py` | CC BY-SA 4.0 |
| `de-sport.json` / `en-sport.json` | 319 / 230 | Eigene Sportfragen (Mannschaftsgrößen, Zählweise, Spielzeiten, Maße und Gewichte, Begriffe, Ursprung, Trophäen, Stadien, Rennstrecken, Vereinsspitznamen – diese überwiegend nur deutsch –, Sportlerinnen und Sportler), ohne Austragungsorte Olympischer Spiele und ohne Sieger und Gastgeber der Fußball-WM der Männer; erzeugt mit `scripts/questions/sport_build.py` | CC BY-SA 4.0 |
| `de-learnclash.json` / `en-learnclash.json` | 51 / 69 | [LearnClash Open Trivia](https://github.com/Pluxia-GmbH/learnclash-open-trivia): kuratierte Auswahl, Antworten gekürzt, falsche Antworten ergänzt | CC BY 4.0 |
| `de-wikidata.json` / `en-wikidata.json` | 515 / 646 | Aus [Wikidata](https://www.wikidata.org) erzeugt (Hauptstädte, Währungen, Elemente, Romane, Gemälde, Opern, Filme, Monde, Berge, Welterbe, Literaturnobelpreis, Landeshauptstädte, Flüsse) | CC0 1.0 |
| `en-opentdb.json` | 2353 | [Open Trivia Database](https://opentdb.com), nur geprüfte Fragen; ohne zeitabhängige, „All of the above“- und sehr spezielle Popkultur-Fragen | CC BY-SA 4.0 |
| `de-opentdb.json` | 1229 | Open Trivia Database, ins Deutsche übersetzt (deutsche Werktitel, metrische Einheiten) und für ein deutsches Publikum ausgewählt | CC BY-SA 4.0 |
| `de-quizfragen.json` | 478 | [nicoruti/quizfragen](https://github.com/nicoruti/quizfragen), gesammelt aus Wer-wird-Millionär-Nachbauten (Patrick-DE/OOT_WWM, PatrikLeg/WerWirdMillionaer); Schweizer Schreibweise angepasst, falsche Lösungen der Vorlage korrigiert | **unklar** (keine Lizenzangabe) |
| `en-opentriviaqa.json` | 9872 | [OpenTriviaQA](https://github.com/uberspot/OpenTriviaQA); ohne Musik/Film/TV, US-spezifische, zeitabhängige und Wahr/Falsch-Fragen | CC BY-SA 4.0 laut Repository, **Herkunft der Fragen unklar** |
| `de-opentriviaqa.json` | 2436 | OpenTriviaQA, ins Deutsche übersetzt (deutsche Titel und Namen), für ein deutsches Publikum ausgewählt; falsche Angaben der Vorlage korrigiert | CC BY-SA 4.0 laut Repository, **Herkunft der Fragen unklar** |
| `de-obmannskinder.json` | 1148 | [ThomasAchatz/obmanns-kinder](https://github.com/ThomasAchatz/obmanns-kinder), Fragenpakete aus den Datenbankmigrationen | **unklar** (keine Lizenzangabe) |
| `de-quizzie.json` | 606 | [bym0/quizzie](https://github.com/bym0/quizzie) | MIT laut README, **Herkunft der Fragen unklar** |
| `de-zepcon.json` | 220 | [Zepcon/quiz](https://github.com/Zepcon/quiz) | MIT laut Repository, **Herkunft der Fragen unklar** |
| `de-sp4c38.json` | 45 | [sp4c38/WerWirdMillionaer](https://github.com/sp4c38/WerWirdMillionaer), ein Wer-wird-Millionär-Nachbau | **unklar** (keine Lizenzangabe) |
| `de-gerritkainz.json` | 451 | [GerritKainz/wer_wird_millionaer](https://github.com/GerritKainz/wer_wird_millionaer); Umlaute wiederhergestellt | GPL-3.0 laut Repository, **Fragen offenbar aus der Fernsehsendung „Wer wird Millionär?“** |

Bereits in den Startdateien enthaltene Fragen und inhaltliche Dubletten zwischen den Dateien sind entfernt.
`packages/server/test/question-files.test.ts` prüft alle Dateien hier (Format, Kategorien, Dubletten je Sprache).
Die Dateien werden mit den Skripten in `scripts/questions/` erzeugt (Ablauf siehe dortige README).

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
