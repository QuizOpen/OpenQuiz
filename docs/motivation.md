# Konzept: Dranbleiben, ohne zu nerven

Stand 13.12.2026. **Alle vier Etappen sind umgesetzt.** Begriffe wie Serie, Schutztag, Flamme, Rahmen, Meisterschaft und Bilanz stehen im [Glossar](../GLOSSARY.md).

## Leitplanken

- Belohnt wird, was beim Spielen ohnehin entsteht; nichts fühlt sich nach Pflicht an.
- Höchstens eine Motivations-Benachrichtigung pro Tag, abschaltbar.
- Während eines Zugs wird nie etwas eingeblendet.
- Für andere sichtbar ist höchstens ein automatisches Zeichen am Avatar (die Flamme).
- Freischaltungen sind rein kosmetisch und betreffen nur neue Teile. Was heute frei wählbar ist, bleibt frei.

## Serie

**Zählweise.** Ein Tag zählt, sobald der Spieler eine Antwort antippt ([progression.ts](../packages/core/src/progression.ts)). Vorher zählte nur ein Tag, an dem eine Partie endete: Damit konnte man die Serie nicht gezielt halten, und ein Zug des Gegners verlängerte sie. Der Serien-Bonus an XP kommt mit der ersten Antwort des Tages und bleibt auch, wenn die Partie später abgebrochen wird.

**Schutztage.** Je 7 Serientage gibt es einen, höchstens 2 auf Vorrat. Er wird bei einem verpassten Tag automatisch eingelöst.

**Gast an Konto anmelden.** Länge und Schutztage stammen aus der Serie, die heute noch lebt, bei zweien aus der längeren. Hat der Spieler danach noch mit dem anderen Konto geantwortet, zählt dieser Tag dazu.

**Flamme.** Vier Stufen ab 7, 30, 100 und 365 Tagen, sichtbar überall, wo der Avatar erscheint. Die längste Serie steht in der eigenen Statistik.

**Warnung.** Um 19 Uhr (Zeitzone der Instanz), wenn alles zutrifft:

- Serie von mindestens 3 Tagen,
- heute noch keine Antwort,
- der Spieler ist in mindestens einer Partie am Zug (die Benachrichtigung führt dorthin, in der Sprache dieser Partie),
- heute ging noch keine Erinnerung an ihn (12 Stunden, 24 Stunden, letzte Chance).

„Du bist dran“ und „Partie beendet“ sind Spielereignisse und zählen nicht gegen den Deckel.

## Level

**Medaille.** Bei jedem Levelaufstieg erscheint bildschirmfüllend eine Medaille mit dem Level, auf dem Ergebnis- oder Startbildschirm. Ein Tipp schließt sie. Bei mehreren Stufen auf einmal erscheint nur die höchste; bei „Bewegung reduzieren“ ohne Animation.

**Freischaltungen.** Bei Level 3, 5, 8, 10, 15 und 20 je ein neues Teil: erst Zubehör (3, 5, 8), dann Rahmen (10, 15, 20). Zur Größenordnung: Level 3 kommt nach rund 10 Partien, Level 10 nach rund 200.

## Kategorie-Meisterschaft

Bronze, Silber und Gold bei 25, 100 und 300 richtigen Antworten je Kategorie. Sichtbar nur in der eigenen Statistik. Gezählt wird die Anzahl, nicht die Trefferquote, also geht nichts verloren. Antworten aus abgebrochenen Partien zählen wie bei der Trefferquote nicht.

## Bilanz gegen Gegner

„3 : 2 gegen Lena“ beim Ergebnis einer Partie und in der Freundesliste, als Anlass zur Revanche. Ohne Benachrichtigung. Gezählt wird wie in der Statistik ([player-stats.ts](../packages/server/src/progression/player-stats.ts)).

## Gestaltung

Aus den abgestimmten Mockups:

- **Flamme** unten links am Avatar (unten rechts steht der Siegerpokal), Farben je Stufe Orange, Rot, Violett, Nachtblau. Große Avatare zeigen die Tageszahl dazu, kleine nur die Flamme.
- **Zubehör:** Sonnenbrille (Level 3), Schal (5), Kopfhörer (8). **Rahmen:** Punkte (10), Lorbeer (15), Strahlen (20). Gesperrte Teile sind sichtbar, mit Schloss und Level.
- Hat der Sieger einen Rahmen, ersetzt dieser im Ergebnis den gelben Siegerring.
- **Startseite:** Serienkarte mit Wochenleiste (gespielt, per Schutztag überbrückt, heute noch offen) und Vorrat an Schutztagen; Levelkarte mit der nächsten Freischaltung.

## Umstellung für bestehende Spieler

Laufende Serien behalten ihren Stand. Freischaltungen, Meisterschaften und Bilanzen gelten sofort rückwirkend, ohne nachgeholte Medaillen.

## Ergänzende Festlegungen

Nicht einzeln abgefragt, vor der Umsetzung änderbar:

- Die Serien-Warnung hat einen eigenen Schalter je Konto, standardmäßig an; ohne erlaubte Benachrichtigungen kommt nichts.
- Ging die Warnung raus, entfällt an diesem Tag die Erinnerung „Lange nicht gesehen“. Die Erinnerungen vor dem Verfall (24 Stunden, letzte Chance) kommen immer.
- Gewarnt wird auch, wenn ein Schutztag den Tag überbrücken würde; so bleibt er erhalten.
- Gewarnt wird nur zwischen 19 und 22 Uhr, damit ein später Serverstart niemanden nachts weckt. Eine Erinnerung vom selben Tag ersetzt die Warnung.
- Vorrat an Schutztagen und Einlösung zeigt die Startseite, ohne Benachrichtigung.
- Schutztage beginnen für alle bei 0, die längste Serie beim aktuellen Stand.
- Jede Medaille erscheint einmal je Konto, nicht je Gerät.
- Die Datenschutzerklärung nennt die Serie als für andere sichtbar.
- Die Wochenleiste zeigt die laufende Woche von Montag bis Sonntag und darin nur die laufende Serie.
- Auf dem Ergebnisbildschirm erscheint die Medaille kurz nach dem Ergebnis, damit man Sieg oder Niederlage zuerst sieht.
- Bei mehreren Stufen auf einmal nennt die Medaille alle dabei freigeschalteten Teile.
- Wird eine laufende Partie abgebrochen, fallen ihre Antworten auch aus der Meisterschaft wieder heraus.
- Die Meisterschaft listet nur Kategorien, in denen der Spieler schon geantwortet hat.
- Die Bilanz beim Ergebnis zählt die beendete Partie schon mit, über Freundes- und Zufallspartien zusammen.

## Etappen

1. Serie neu zählen, mit Schutztagen und XP-Bonus
2. Serienkarte mit Wochenleiste, Flamme, längste Serie, Warnung mit Schalter
3. Medaille und Freischaltungen
4. Meisterschaft und Bilanz

Jede Etappe ist für sich auslieferbar; Etappe 2 setzt Etappe 1 voraus.

## Nicht enthalten

- **Autoren-Wirkung** („deine Fragen wurden 500-mal beantwortet“): gestrichen.
- **Wochenwertung unter Freunden** und **Abzeichen-Sammlung**: für später vorgemerkt.
- **Tagesaufgaben**: bewusst nicht, sie fühlen sich nach Pflicht an.
