# Wochenlauf für „Aktuelles“

Anleitung für den Agenten, der jeden Montag die Wochenausgabe der Kategorie „Aktuelles“ schreibt und als Pull Request
vorlegt. Format, Übernahme und Ablauf in der App: [aktuelles.md](aktuelles.md). Ein Mensch prüft und merged den Pull Request;
erst danach sieht die App die Fragen.

## Ort der Ausgaben

Die Ausgaben liegen nicht auf `main`, sondern auf dem eigenen Branch **`aktuelles-fragen`**, damit eine App-Version pro Woche
nicht nötig ist. Im Wurzelordner des Branches stehen `index.json` und die Dateien `YYYY-MM-DD.json`. Die Instanz liest sie über
`NEWS_QUESTIONS_URL=https://raw.githubusercontent.com/QuizOpen/OpenQuiz/aktuelles-fragen`.

Der Pull Request kommt von `aktuelles/YYYY-MM-DD` nach `aktuelles-fragen`, enthält genau eine neue Datei plus den neuen Eintrag in
`index.json`, und sein Titel lautet „Add the current-affairs edition of YYYY-MM-DD“ (Englisch wie alle Pull Requests).

## Ablauf

1. Aktuellen Stand holen: `main` (dort liegen Prüfskript und diese Anleitung) und `aktuelles-fragen` (als eigener Worktree).
2. Das Datum des Montags der laufenden Woche bestimmen. Gibt es die Datei schon, endet der Lauf ohne Änderung.
3. **Artikel sammeln** aus den erlaubten Quellen (unten), Zeitraum: die letzten 7 Tage vor dem Montag. Gelesen werden Titel,
   Teaser und der Artikeltext selbst.
4. **Fragen schreiben**, rund 100 Kandidaten, danach die besten 50 bis 60 auswählen. **Im Zweifel weniger:** Eine Frage,
   die nicht sicher belegt, eindeutig und unbedenklich ist, fliegt raus und wird nicht durch eine schwächere ersetzt. Die
   Anteile sind ein Ziel, keine Bedingung:

   | Thema (`topic`) | Anteil | Beispiele |
   | --- | --- | --- |
   | `politik` | 28 % | Wahlen, Regierungen, Gesetze, Außenpolitik |
   | `wirtschaft` | 14 % | Unternehmen, Märkte, Preise, Arbeit |
   | `sport` | 14 % | Ergebnisse, Wechsel, Rekorde |
   | `wissen` | 10 % | Wissenschaft, Technik, Kurioses |
   | `unterhaltung` | 34 % | Promis und Boulevard, Film, Musik, TV, Medien |

   Etwa zwei Drittel der Unterhaltungsfragen sind Promi- und Boulevard-Fragen, der Rest Film, Musik und Fernsehen.

   Gibt ein Thema weniger her, bekommt es weniger Fragen. Die Lücke wird nur mit Fragen gefüllt, die für sich gut genug
   sind, sonst bleibt die Ausgabe kleiner.
5. **Jede Frage belegen.** Zu jeder Frage gehört ein wörtlicher Satz aus dem Artikel, der die richtige Antwort trägt. Das Prüfen
   geschieht im Arbeitsverzeichnis, nicht in der Datei: Stimmt ein Satz nicht wörtlich mit dem geladenen Artikel überein, fliegt
   die Frage raus oder wird umgeschrieben. Die Wissensbasis des Modells ist keine Quelle, auch nicht zum „Gegenprüfen“.
6. **Gegenlesen** (eigener Abschnitt unten), bevor die Datei als fertig gilt.
7. Datei schreiben, `index.json` ergänzen, dann prüfen (auch eine kleine Ausgabe ab 10 Fragen ist gültig):
   ```bash
   node scripts/news/validate-edition.ts <Worktree von aktuelles-fragen>/YYYY-MM-DD.json
   ```
   Fehler müssen weg sein; Warnungen liest man und begründet im Pull Request, falls sie bleiben.
8. Pull Request öffnen. Im Text: Zahl der Fragen je Thema, Warnungen des Prüfskripts, beim Gegenlesen umformulierte und
   gestrichene Fragen mit Grund, nicht erreichte und auffällige Quellen.

## Gegenlesen

Ein eigener Durchgang, nachdem die Auswahl steht. Belegt ist eine Frage da schon; geprüft wird, ob sie als Quizfrage
taugt. Gelesen wird jede Frage mit ihren vier Antworten so, wie sie jemand in vier Wochen sieht, ohne den Artikel zu
kennen. Steht ein Unteragent zur Verfügung, liest er: Er bekommt nur die Fragen und die Regeln, nicht die Notizen aus
dem Schreiben.

| Prüffrage | Bei Nein | Beispiel |
| --- | --- | --- |
| Stimmt die Formulierung auch in vier Wochen noch? | umformulieren | nicht „Gegen wen spielt Zverev im Halbfinale?“, sondern „Wer war im Halbfinale als sein Gegner angesetzt?“ |
| Fragt sie nach etwas, das in dieser Woche passiert, beschlossen oder bekannt geworden ist? | streichen | „Wie oft gewann Billie Jean King in den 1960er- und 70er-Jahren in Wimbledon?“ war vor einem Jahr genauso zu beantworten, auch wenn ein Artikel der Woche es erwähnt |
| Versteht man sie beim ersten Lesen, und fragt sie nach dem Kern der Meldung? | umformulieren oder streichen | der Anteil einer Zahlungsart vor vier Jahren ist ein Nebendetail |

Im Zweifel streichen; nachgerückt wird nur mit einer Frage, die alle drei Prüfungen besteht. Eine umformulierte Frage
muss weiterhin durch den belegten Satz gedeckt sein.

## Wann der Lauf abbricht

Nur wenn weniger als **10** sichere Fragen zusammenkommen oder ein technischer Fehler (Branch, Prüfskript, Pull Request)
die Ausgabe verhindert. Dann gibt es keinen Pull Request, sondern einen Bericht mit dem Grund.

Kein Grund zum Abbruch: ein unerreichbares oder gesperrtes Portal (die übrigen Quellen nutzen, den Ausfall nennen), ein
dünnes oder leeres Thema, eine Feiertagswoche, ein leerer Feed. Bevor ein Thema als leer gilt, werden alle Wege aus
„Artikel finden“ versucht.

## Artikel finden

| Quelle | Weg | Hinweis |
| --- | --- | --- |
| Deutschlandfunk | `https://www.deutschlandfunk.de/<name>.sitemap` (Liste in `robots.txt`), `…/nachrichten-100.rss` | Kurzmeldungen reichen oft nur wenige Tage zurück |
| Deutschlandfunk Sport | `https://www.deutschlandfunk.de/sportnachrichten-100.html` | Das Sportportal und sein RSS-Feed zeigen kaum Aktuelles |
| Promiflash | `https://www.promiflash.de/sitemaps/sitemap-articles-YYYY-MM.xml` | Der ganze Monat; `sitemap-news.xml` nur die letzten Tage |
| Filmstarts | `https://www.filmstarts.de/news/`, Artikel unter `/nachrichten/<Nummer>.html` | |
| MusikWoche | `https://musikwoche.de/feed/?paged=N` | |
| Sport1 | `https://wp.sport1.de/sitemap/news/current` | Etwa die letzten drei Tage |
| Destatis | `https://www.destatis.de/SiteGlobals/Functions/RSSFeed/DE/RSSNewsfeed/Aktuell.xml` | Pressemitteilungen mit Zahlen zu Wirtschaft und Gesellschaft |

## Regeln für die Fragen

- **Zeitbezug in der Frage.** „Im Dezember 2026 …“, „nach der Wahl am Sonntag …“. Die Frage muss auch in vier Wochen noch
  eindeutig sein und darf nicht von „heute“ oder „gestern“ leben. Was bei Redaktionsschluss noch aussteht (Spiel, Wahl,
  Start, Entscheidung), steht nicht im Präsens oder Futur, sondern als Stand von damals: „war angesetzt“, „kündigte an“.
- **Eine Nachricht der Woche**: Zeitlose Fakten aus Porträts, Jubiläumstexten, Rückblicken oder Nebensätzen sind keine
  Aktuelles-Fragen, auch wenn der Artikel neu ist. Probe: Hätte man die Frage schon vor einem Jahr genauso stellen und
  beantworten können, fliegt sie raus.
- **Eine richtige Antwort**, drei falsche, die glaubhaft, aber eindeutig falsch sind. Keine „alle/keine der genannten“. Falsche
  Antworten dürfen aus dem Allgemeinwissen kommen, die richtige nie.
- **Kurz**: Frage höchstens 300 Zeichen, Antworten höchstens 100.
- **Quelle**: `Name, 8. Dezember 2026 https://…` mit dem Namen der Quelle und dem Veröffentlichungsdatum des Artikels.
- **Keine Dubletten** zu den Ausgaben der vergangenen Wochen: Die Fragen der letzten beiden Dateien vorher lesen.
- **Gossip-Tabus**: keine Gerüchte, keine Verdachts- und Ermittlungsmeldungen, keine Gesundheit, keine Sexualität, keine Kinder,
  keine Todesfälle und keine Opferzahlen. Im Zweifel weglassen. Das Prüfskript warnt bei einigen Stichwörtern; die Warnung
  ersetzt das Lesen nicht.
- **Keine Wertung**: Meinungen, Kommentare und Umfragen zur Beliebtheit sind keine Fragen.

## Erlaubte Quellen

Nur Seiten, deren Nutzungsbedingungen oder `robots.txt` automatisiertes Lesen nicht ausschließen (geprüft im Dezember 2026):

| Quelle | Themen |
| --- | --- |
| deutschlandfunk.de, deutschlandfunkkultur.de | Politik, Wirtschaft, Sport, Wissen, Kultur |
| nachrichtenleicht.de | Politik und Alltag in einfacher Sprache |
| de.wikipedia.org (Ereignisse des Monats) | nur zur Orientierung, nicht als `source` |
| promiflash.de | Promis und Boulevard |
| filmstarts.de | Film und Fernsehen |
| musikwoche.de | Musik |
| sport1.de | Sport |
| destatis.de | Wirtschaft, Gesellschaft (Weiterverwendung mit Quellenangabe erlaubt) |

Nicht nutzbar sind Spiegel, Zeit, Tagesschau, n-tv, Sportschau, DWDL, RND, ORF, SRF, BR, NDR, MDR, Watson, Heise, Deutsche
Welle, kicker, kino.de, DOSB, bundesliga.com und sport.de. Das
Prüfskript lässt in `source` nur die Seiten der Tabelle zu. Neue Quellen kommen erst in die Liste (`ALLOWED_HOSTS` im
Prüfskript, diese Tabelle), wenn jemand ihre Bedingungen gelesen hat. Die Cloud-Umgebung des Laufs muss jeden Host in ihren Netzwerkeinstellungen erlauben (auch `wp.sport1.de`), sonst ist
die Quelle dort gesperrt. Beim Abruf gilt: höflich bleiben (ein Aufruf pro
Sekunde, bei Deutschlandfunk fünf Sekunden Pause laut `robots.txt`), `robots.txt` beachten, keine Anmeldung umgehen.

Die RSS-Feeds der Seiten decken oft nur wenige Tage ab; für die ganze Woche hilft die Suche der jeweiligen Seite.
