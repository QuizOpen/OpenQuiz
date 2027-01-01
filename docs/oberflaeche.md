# Konzept: Aufgeräumte Oberfläche

Stand 14.12.2026. **Umgesetzt** nach dem Mockup „A2 · Startseite, eine Box“. Anlass: Mit dem [Dranbleiben-Konzept](motivation.md) und den [Clubs](clubs.md) wollen beide auf die Startseite und in das Partie-Ergebnis.

## Befund

Gemessen am 13.12.2026 mit erfundenen Spielern, 360 px Breite:

- **Startseite:** 2214 px, rund drei Handybildschirme, noch ohne „Deine Clubs“. Die Serie erscheint viermal (Kopfzeile, Serienkarte, Rangliste, Profil), Name und Avatar zweimal, Elo und Partienzahl stehen neben Ranglisten- und Statistik-Karte ein zweites Mal im Profil.
- **Ergebnis:** Zwei Karten zeigen dieselben beiden Spieler (Punktestand, darunter Siegerbild). Zwei gleich starke Knöpfe (Revanche, Nächste Partie), darunter zwei weitere und eine Statuszeile.
- **Sieger mit Rahmen:** Lorbeer, Flamme und Pokal liegen übereinander am selben Avatar.

## Leitregeln

1. **Oben steht, was ich jetzt tun kann.** Stand und Vergleich kommen darunter.
2. **Jede Angabe einmal je Seite.**
3. **Eine Zeile je Thema, Einzelheiten auf der eigenen Seite.**
4. **Ohne Inhalt kein Platz:** Leere Abschnitte fehlen ganz.
5. **Ein Hauptknopf je Bildschirm.**
6. **Am Avatar hängt nur, was dem Spieler gehört** (Rahmen, Flamme). Was diese Partie betrifft, steht daneben.

## Startseite

Reihenfolge von oben:

| # | Block | Inhalt | Wann |
| --- | --- | --- | --- |
| 1 | Spielen | „Gegen Freund“ und „Zufallsgegner“ nebeneinander, ohne Kartenrahmen; wer noch nie gespielt hat, sieht zuerst „Erstes Spiel starten“ über die volle Breite, darunter „Gegen Freund“ | immer |
| 2 | Du bist dran | eine Karte mit Zeilen, neue Ergebnisse zuoberst | wenn etwas wartet |
| 3 | Dein Stand | eine Box: Serie mit Schutztagen und Wochenleiste, Level mit Balken, Wochenrang und Gesamtrang mit Elo, oben rechts „Statistik ›“; die ganze Box führt zur Statistik, nur die beiden Ränge zu ihrer Rangliste (der einzige Weg dorthin) | immer |
| 4 | Deine Clubs | eine Zeile je Club, höchstens drei, dann „Alle Clubs ›“ zu „Gegen Freund spielen“ | mit Club |
| 5 | Läuft | Warten auf Gegner und offene Einladungen als Zeilen | wenn vorhanden |
| 6 | Beendet | die letzten drei, dann „Alle anzeigen“ | wenn vorhanden |
| 7 | Fragen beisteuern | Textlink | wie heute |

Offene **Clubeinladungen** stehen als eigene Karte „Einladungen“ zwischen „Du bist dran“ und „Dein Stand“ ([clubs.md](clubs.md)).

Bedingte Hinweise (Konto sichern, Benachrichtigungen erlauben, laufende Gegnersuche) bleiben, wo sie heute sind, direkt unter „Spielen“ beziehungsweise „Du bist dran“.

Zu den bedingten Hinweisen gehört auch der auf die Android-App bei Google Play: nur im Browser auf Android, nur auf der Instanz, mit der sich die App verbindet, nicht bei installierter App (soweit Chrome das sagen kann) und nach dem Wegklicken nie wieder. Eine automatische Weiterleitung zum Store gibt es nicht: Sie finge Einladungs- und Anmeldelinks ab, und ein Gastkonto aus dem Browser kommt nicht von selbst in die App mit. Im Footer steht der Verweis für alle Geräte.

Die Gegnersuche startet nie von selbst, auch nicht beim ersten Besuch: Wer nur kurz vorbeischaut, stünde sonst 24 Stunden in der Warteschlange, und ein echter Spieler wartete vergeblich auf seinen Zug.

Die Erinnerung an Benachrichtigungen bleibt auf der Startseite, solange sie im Browser ausgeschaltet sind: Wartet man auf einen Gegner und wurde noch nie gefragt, als Hinweiskasten mit Begründung, sonst als einzelner Knopf „Benachrichtigungen aktivieren“. Sie ist wichtig, weil man sonst den eigenen Zug verpasst; das Benutzermenü allein reicht dafür nicht.

**Es entfällt auf der Startseite:**

| Heute | Künftig |
| --- | --- |
| Karte „Deine Statistik“ | Seite „Statistik“, erreichbar über „Statistik ›“ in „Dein Stand“ und über das Benutzermenü |
| Karte „Profil“ mit Level, Elo, Partien | Level in „Dein Stand“, Elo beim Gesamtrang, Partienzahl in der Statistik, Avatar ändern im Benutzermenü |
| Ranglisten-Karte | Wochenrang und Gesamtrang in „Dein Stand“ |
| Nächste Freischaltung, Erklärtext zu Schutztagen | Seite „Statistik“, oben |
| Zeilen der Ranglisten-Vorschau | Seite „Ranglisten“; wer nicht in der Spitze steht, sieht dort seine Nachbarn (fünf davor, fünf dahinter) |
| „Anmelden“ in der Karte „Profil“ | Textlink neben „Fragen beisteuern“, für jeden Gast |

**„Dein Stand“ im Einzelnen:**

- Drei Tippziele: „Statistik ›“, Wochenrang, Gesamtrang. Die Ränge führen in die jeweilige Rangliste.
- Die Elo-Zahl steht beim Gesamtrang, weil diese Rangliste nach Elo sortiert ist.
- Ist heute noch keine Frage beantwortet, erscheint die gelbe Zeile „Heute noch offen“. Nur dann drängt sich die Serie auf.
- Ohne Serie fehlen Flamme, Schutztage und Wochenleiste, der Rest bleibt.
- Ohne Rang steht „–“; warum, erklärt die Ranglisten-Seite.

Im Mockup ist die Seite damit etwa halb so lang (rund 1100 px bei ähnlich vielen Partien), und auf dem ersten Bildschirm stehen Spielen, fällige Partien, Stand und Clubs.

## Ergebnis einer Partie

Eine Karte statt zwei, darunter die Runden.

1. **Ausgang** als Überschrift („Gewonnen!“), darunter klein die Elo-Änderung, beim Zufallsgegner mit der Art der Partie („Zufallsgegner · Elo −12“). Freundespartien bekommen nur die Elo-Änderung („Elo −12“), kein Label: „Freund“ läse sich wie ein Eintrag in der Freundesliste.
2. **Beide Spieler** nebeneinander mit Name und großem Punktestand. Der Sieger ist größer, der Verlierer blass, der Pokal steht **neben dem Namen**. Der gelbe Siegerring entfällt, so sieht jeder Rahmen gleich gut aus.
3. **Zeilen**, je eine:
   - „Bilanz gegen Mia 3 : 2“ mit schmalem Balken
   - „+3 Ligapunkte · Familie, Büro“ (alle Clubs in einer Zeile, weil die Punkte überall gleich sind)
   - „Verein: diese Woche schon 3 Partien gewertet“, nur wenn man sonst Punkte bekommen hätte
   - „Als Freund speichern“, nur solange der Gegner keiner ist (in der laufenden Partie steht es unter den Runden, außer während einer Frage)
4. **Ein Hauptknopf** „Revanche“, darunter „Nächste Partie“ (wenn man anderswo dran ist) und als Textlinks „Neuer Gegner“ und „Zur Startseite“.

Ohne Ligapunkte (Niederlage) fehlt die Club-Zeile. Höchstens zwei Club-Zeilen, gleich in wie vielen Clubs beide sind.

**Levelmedaille:** bleibt, wie sie ist, als Überlagerung nach dem Ergebnis. Sie braucht keinen Platz auf der Seite, und Ligapunkte erscheinen nie in ihr.

## Avatar-Schmuck

- Rahmen erst ab 40 px; kleiner sind sie nicht zu erkennen und drücken, wie heute in der Kopfzeile, gegen den Namen.
- Flamme wie bisher überall, groß mit Tageszahl.

## Was sich gegenüber früheren Entscheidungen ändert

| Bisher festgelegt | Vorschlag |
| --- | --- |
| [motivation.md](motivation.md): eigene Serienkarte und Levelkarte auf der Startseite (umgesetzt) | zusammengelegt zu „Dein Stand“ |
| [motivation.md](motivation.md): gewählter Rahmen ersetzt den Siegerring | der Siegerring entfällt ganz |
| [clubs.md](clubs.md): Ranglisten-Karte bleibt unverändert, ohne Club sieht die Startseite aus wie heute | die Ranglisten-Karte geht für alle in „Dein Stand“ auf, „Deine Clubs“ steht darunter |
| [clubs.md](clubs.md): eine Ligapunkte-Zeile je Club im Ergebnis | eine gemeinsame Zeile |

## Umsetzung

1. **Aufräumen**, unabhängig von Clubs: Ergebnis als eine Karte, Startseite in neuer Reihenfolge, Statistikseite übernimmt Freischaltung, Partienzahl und den Erklärtext zu den Schutztagen.
2. **Clubs** setzen darauf auf: „Deine Clubs“ (Block 4) und die Ligapunkte-Zeile.
