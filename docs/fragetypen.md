# Neue Fragetypen ohne Ton

Status: **beschlossen (Dezember 2026); umgesetzt sind die Arbeitspakete 1 bis 9**. Zurückgestellte und verworfene Ideen: [ideen.md](ideen.md). Begriffe: [Glossar](../GLOSSARY.md).

## Fragetypen und Kategorien

Vier neue **Kategorien**, damit in jeder **Runde** nur eine Regel gilt. Mit dann 17 Kategorien wird jede spielbare weiterhin mindestens einmal je **Partie** angeboten.

| Kategorie | Inhalt | Wertung |
| --- | --- | --- |
| Bilderrätsel | Flagge, Umriss, Wappen, Markenlogo, Kunstwerk, Stadtplan; Bild und vier Antworten | wie heute |
| Zoom | **Zoomfrage**: Ausschnitt, der sich bis zum ganzen Bild weiten darf | **Duellfrage**: unter den richtigen Antworten gewinnt die schnellere |
| Schätzen | **Schätzfrage**: Regler zwischen zwei Grenzwerten | **Duellfrage**: wer näher dran ist |
| Reihenfolge | Vier Einträge sortieren | richtig nur, wenn alles stimmt |

Außerdem kommen in die **bestehenden** Kategorien Fragen mit vier Antworten: Reihenfolge („Welcher dieser Filme erschien zuerst?“), Schätzen („Wie hoch ist die Zugspitze?“ mit vier Werten) und höher oder tiefer („Welches Land hat die meisten Einwohner?“). Zahlen wie Einwohner veralten; solche Fragen brauchen eine Jahresangabe im Text.

## Quellen

| Fragetyp | Quelle und Lizenz | Worauf achten |
| --- | --- | --- |
| Flagge | Wikimedia Commons, meist gemeinfrei | Höchstens rund 200 Fragen; ähnliche Flaggen als falsche Antworten wählen |
| Umriss | [Natural Earth](https://www.naturalearthdata.com/), gemeinfrei | Kleinstaaten sind als Umriss kaum erkennbar |
| Wappen | Commons, Lizenz je Datei | Hoheitszeichen sind auch bei freier Bildlizenz rechtlich geschützt; nur Bund, Länder und Staaten ohne die Schweiz ([ADR 0009](adr/0009-wappen-und-markenlogos.md)) |
| Markenlogo | Commons, gemeinfreie Dateien | Nur schlichte Zeichen ohne Markennamen; Marken bleiben geschützt ([ADR 0009](adr/0009-wappen-und-markenlogos.md)) |
| Kunstwerk | Wikidata und Commons, gemeinfreie Gemälde | Bekannte Werke sind leicht, unbekannte reines Raten; Trennschärfe beobachten |
| Stadtplan | OpenStreetMap-Daten (ODbL) | Selbst ohne Beschriftung rendern, keine Kacheln von tile.openstreetmap.org herunterladen; „© OpenStreetMap“ am Bild |
| Zoom | Commons-Fotos, meist CC BY oder BY-SA | Urheber je Bild nennen |
| Zahlen und Daten | Wikidata, CC0 | Stand der Zahl festhalten |

Kein Material mit Verbot kommerzieller Nutzung, solange sich genug freies findet. Bildfragen erstellt anfangs nur das Projekt, ohne Upload durch Spieler.

## Reihenfolge

- Sortiert wird durch Antippen, ohne Ziehen, für Finger, Maus, Tastatur und Screenreader gleich: Jeder Eintrag bekommt die nächste Nummer, nochmal antippen nimmt sie zurück. Der vierte Eintrag schickt die Antwort sofort ab und hält die Uhr an; „Fertig“ erscheint nur, wenn das Senden gescheitert ist. Wer die 20 Sekunden vor dem vierten Eintrag verpasst, hat nichts abgegeben.
- Die Auflösung zeigt die richtige Folge mit den Werten, nach denen sortiert wird. Gespeichert sind die vier Einträge in dieser Folge (`question_versions.answers`) und die Werte daneben (`answer_values`); jeder Spieler sieht sie in eigener Mischung.
- Die abgegebene Folge ist eine Zahl (`answer_log.choice`, 0 = richtig), deshalb bleiben Wertung, Trefferquote und Band wie heute. Eine Verteilung je Antwort und den Hinweis „auffällig“ gibt es nicht.
- Die Fragen stammen aus Wikidata, die Tiergewichte aus EltonTraits 1.0, beide CC0 ([Generator](../scripts/questions/order_build.py)). Höchstens die Hälfte sortiert nach Jahreszahlen; Einwohnerzahlen tragen den Stand im Fragetext.

## Duellfragen

Begründung: [ADR 0007](adr/0007-duellfragen.md).

- Je Duellfrage gibt es höchstens einen **Punkt**. Gleichstand (gleicher Abstand, oder weniger als 0,5 s Unterschied) gibt beiden einen.
- Beim Zoom zählen nur richtige Antworten. Beim Schätzen gewinnt eine abgegebene Antwort gegen einen Zeitablauf.
- Der erste **Spieler** sieht den Punkt als „offen“, bis der zweite geantwortet hat. Beim Zoom erfährt er sofort, ob seine Antwort richtig war.
- Zoomfragen zählen wie bisher für **Trefferquote**, **Band**, **Trennschärfe** und **Meisterschaft**.
- Schätzfragen zählen nicht für Trefferquote, Band und Trennschärfe: Im Schnitt gewinnt jeder etwa die Hälfte, egal wie schwer die Frage ist. Ein gewonnener Punkt zählt für die Meisterschaft.
- Die Zeit beim Zoom misst der Client. Der Server nimmt sie nur an, wenn sie nicht über seiner eigenen Messung liegt und höchstens 2 s darunter; sonst zählt seine eigene.
- Verfällt die Partie oder gibt jemand auf, während erst einer geantwortet hat, bekommt dieser den offenen Punkt (beim Zoom nur bei richtiger Antwort). In abgebrochenen Partien zählt nichts.

### Zwischenstand und Ergebnis

- Der Stand zählt nur entschiedene Punkte. Dass ein Punkt offen ist, zeigen Auflösung und Rückblick mit einer Frage („Schnell genug gewesen?“ beim Zoom, „Nah genug dran?“ beim Schätzen), die Rundenübersicht mit ◐.
- Sobald beide geantwortet haben, stehen beide an der Antwort: beim Zoom die Avatare mit ihrer Zeit, beim Schätzen auf dem Regler. Darunter steht, wer den Punkt hat. Dasselbe gilt im Rückblick. Endete die Partie durch Aufgabe oder Verfall, bevor der Gegner die Frage gespielt hat, steht dort nur, wer den Punkt hat. Nur bei der laufenden Zoomfrage stehen Ergebnis und Punkt als ein Satz am Bild, an der Stelle der Restzeit: Unter den vier Antworten läge er auf dem Handy außerhalb des Schirms.

### Ablauf einer Zoomfrage

- Zu Beginn ist ein Sechstel der Breite und Höhe zu sehen. Der Ausschnitt weitet sich gleichmäßig (um einen festen Faktor je Zeit) und zeigt nach 15 s das ganze Bild; die letzten 5 s bleibt es stehen. Werte: `zoomStartScale` und `zoomSeconds` in `packages/core/src/config.ts`.
- Wo der Ausschnitt beginnt, ist je Foto von Hand festgelegt (`images.focus_x`, `focus_y`, die Mitte des ersten Ausschnitts): an einer Stelle, die etwas andeutet, ohne alles zu verraten.
- Das Bild wird erst mit der Frage geladen, damit niemand es vorab ansehen kann. Zoom und Zeitmessung des Clients beginnen, sobald es da ist; bis dahin lässt sich nicht antworten. Netz und Laden zählen so bis zusammen 2 s nicht mit, darüber gilt die Messung des Servers.
- Nach einem Neuladen geht es dort weiter, wo die Uhr des Servers steht. Lässt sich das Bild nicht laden, sind die Antworten trotzdem wählbar, und es zählt die Zeit des Servers.
- Mit der Antwort erscheint im Zeitraffer das ganze Bild.
- Die falschen Antworten sehen der Lösung ähnlich (Farbe, Struktur, Form; [zoom_similar.txt](../scripts/questions/data/zoom_similar.txt)), sonst verriete schon der erste Ausschnitt sie. Das ganze Bild muss sie trotzdem eindeutig ausschließen.

### Schätzfragen

- **Regler:** Der große Wert steht über einem gewöhnlichen Schieberegler, den auch Tastatur und Screenreader bedienen; „−“ und „+“ stellen um einen Schritt. Erst wer den Regler bewegt hat, kann den Tipp abgeben. Läuft die Zeit ab, gilt ein bewegter Regler als abgegeben.
- **Skala:** nur linear. Es gewinnt der kleinere Abstand, und eine logarithmische Skala ließe sich bei kleinen Displays schlechter einstellen. Fragen, deren Wert um Größenordnungen offen ist, passen deshalb nicht.
- **Grenzwerte:** Jede Frage speichert ihre eigenen. Bei den mitgelieferten liegt die Lösung an einer je Frage gezogenen Stelle zwischen 5 und 95 %, und weil beide die Grenzen vor dem Tipp sehen, verraten auch sie nicht, auf welcher Seite (`scripts/questions/estimate_build.py`; ein Test prüft die Verteilung). Deshalb wird kein Regler nachträglich bei null oder beim laufenden Jahr abgeschnitten: Sonst stünde die Lösung in jedem Regler ab 0 rechts der Mitte. Weit über null oder lange zurück gilt die Spannweite des Themas, näher an der Schranke wird das Verhältnis der Grenzen zu ihr unabhängig von der Lage gezogen. In Kauf genommen: Ähnliche Fragen bekommen verschieden breite Regler.
- **Inhalt:** vor allem außerhalb der Geografie (Körper, Tiere, Gewichte, Preise und Kosten, Technik, Sport, Kultur). Zahlen, die sich ändern, nennen ihren Stand im Fragetext.

In Kauf genommen: Mit Entwicklerwerkzeugen lässt sich das ganze Bild sofort sehen, und Schnelligkeit benachteiligt langsame Leser, eingeschränkte Motorik und Screenreader, auch beim **Elo**.

## Alte Apps

Die Android-App bringt ihre Oberfläche selbst mit, und der Server kennt ihre Version nicht. Eine alte App könnte eine neue Frage nicht darstellen, und der Spieler verlöre sie durch Zeitablauf.

- Die Oberfläche meldet bei jeder Anfrage, welche **Fragetypen** sie kann (`?questionTypes=…`, `SUPPORTED_QUESTION_TYPES` in `packages/core/src/question-types.ts`). Fehlt die Angabe, gilt nur Text mit vier Antworten. Der Fragetyp steht je Kategorie in `categories.question_type`.
- Der Server merkt sich je Konto die Meldung der zuletzt benutzten Oberfläche; der Postfach-Abruf im Hintergrund zählt nicht.
- Neue Kategorien werden nur angeboten, wenn beide Spieler sie darstellen können. Geprüft wird einmal, beim Start der **Partie**; bei Einladungen ist das die Annahme.
- Trifft doch eine alte App auf eine neue Kategorie (Gerätewechsel), lehnt der Server schon ihre Wahl ab, und die anderen Angebote bleiben wählbar. Beim Abruf der Frage startet er die Uhr nicht. Beide Male antwortet er mit „Bitte aktualisiere die App“. Alte Apps zeigen Fehlermeldungen des Servers bereits an.
- Kein Zwangsupdate. Der Verfall gilt wie sonst, auch für jemanden, der deshalb nicht spielen kann.

## Gilt für alle Bildfragen

- Bilder liefert der eigene Server unter neutralen Namen aus. Ein Link auf Commons verriete die Lösung im Dateinamen und gäbe die IP-Adresse der Spieler weiter.
- Die Dateien liegen im Repository ([data/images](../data/images/README.md), [ADR 0008](adr/0008-bilder-im-repository.md)).
- Der **Bildnachweis** steht klein unter dem Bild: während der Frage Urheber und Lizenz, wo die Lizenz es verlangt, nach der Antwort und im Rückblick auch Titel, Links und „bearbeitet“. Gemeinfreie Bilder zeigen ihn erst dann, weil der Urheber oft die Lösung ist.
- Ein Alternativtext darf die Lösung nicht nennen; für Screenreader bleiben manche Bildfragen unlösbar.
- Bilder sind sprachunabhängig: Einmal beschafft, dienen sie deutschen und englischen Fragen.

## Arbeitspakete

Jedes Paket läuft in eigenem Branch und eigenem Chat.

| Nr. | Paket | Braucht | Noch zu klären |
| --- | --- | --- | --- |
| 1 | Fragetyp-Fähigkeiten der Clients und Update-Hinweis; **zuerst veröffentlichen** | – | |
| 2 | Bild-Grundlage: speichern, ausliefern, Lizenzangabe, Meldung und Korrektur | 1 | |
| 3 | Kategorie „Bilderrätsel“ mit Flaggen und Umrissen | 2 | |
| 4 | Kunstwerke, Stadtpläne, Wappen, Markenlogos | 3 | |
| 5 | Wertung im Duell (Punkt erst, wenn beide geantwortet haben) | 1 | |
| 6 | Kategorie „Schätzen“ mit Regler | 5 | |
| 7 | Kategorie „Zoom“ | 2, 5 | |
| 8 | Kategorie „Reihenfolge“ | 1 | |
| 9 | Fragen mit vier Antworten: Reihenfolge, Schätzen, höher oder tiefer | – | |
