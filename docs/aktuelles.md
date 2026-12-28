# Aktuelles

Die Kategorie „Aktuelles“ (`aktuelles`) stellt Fragen zu Ereignissen der letzten Wochen: Politik, Wirtschaft, Sport,
Wissenschaft und vor allem Unterhaltung und Promis. Eine KI schreibt sie jede Woche aus Nachrichtenquellen. Im Spiel verhält
sich die Kategorie wie jede andere (Auswahl, Zufallspartien, Elo, Meisterschaft), nur auf Deutsch. Dass eine KI die Fragen
schreibt, steht nicht im Namen: Die Kategorieauswahl und die Bildschirme vor der ersten Frage zeigen dazu das Emblem
„KI“.

Begriffe: [Aktuelle Frage, Wochenausgabe, abgelaufen](../GLOSSARY.md). Entscheidung zur Übernahme:
[ADR 0005](adr/0005-wochenausgaben-werden-einmal-uebernommen.md).

## Wochenausgabe

Jede Woche entsteht eine Datei `YYYY-MM-DD.json` (Datum des Montags) mit in der Regel rund 50 Fragen (mindestens 10), dazu die Liste `index.json`:

```json
{ "files": ["2026-12-14.json", "2026-12-21.json"] }
```

```json
{
  "edition": "2026-12-14",
  "language": "de",
  "questions": [
    {
      "category": "aktuelles",
      "text": "Mitte Dezember 2026: Wer löste Benjamin Netanjahu als Ministerpräsident Israels ab?",
      "correct": "Gadi Eisenkot",
      "wrong": ["Jair Lapid", "Naftali Bennett", "Benny Gantz"],
      "source": "Deutschlandfunk, 10. Dezember 2026 https://www.deutschlandfunk.de/…"
    }
  ]
}
```

- `edition` muss dem Dateinamen entsprechen, `category` ist immer `aktuelles`, `language` immer `de`. Sonst nimmt die App die
  Datei nicht an und versucht es beim nächsten Lauf wieder; der Fehler steht im Log.
- Die Frage nennt ihren Zeitbezug („Mitte Dezember 2026 …“). `source` hat die Form „Name, Datum Adresse“; der Link erscheint im
  Review (nicht im Spiel).
- Fragen und Antworten folgen den Grenzen aller Fragen (Text 10 bis 300 Zeichen, Antworten bis 100, vier verschiedene).

Inhaltlich gilt: Quellen sind nur Seiten, die automatisierte Nutzung nicht ausschließen (bisher Deutschlandfunk, Promiflash,
Filmstarts, MusikWoche, Sport1, Destatis); nie das Wissen des Modells. Gossip nur über öffentliche oder selbst bestätigte Ereignisse, nichts zu
Gerüchten, Ermittlungen, Gesundheit, Sexualität oder Kindern, keine Opferzahlen bei Anschlägen und Katastrophen.

Wie die Wochenausgabe entsteht (Branch, Quellen, Regeln), steht in [aktuelles-wochenlauf.md](aktuelles-wochenlauf.md); das Skript
`scripts/news/validate-edition.ts` prüft Format und Quellenliste und warnt bei wenigen Fragen oder schiefer Themenverteilung (`node scripts/news/validate-edition.ts <Datei>`).
Dafür trägt jede Frage in der Datei zusätzlich ein Feld `topic` (`politik`, `wirtschaft`, `sport`, `wissen`, `unterhaltung`); die
App ignoriert es.

## Übernahme

`NEWS_QUESTIONS_URL` in der `.env` zeigt auf den Ordner mit `index.json` (https; zum Entwickeln auch `http://localhost`).
Ohne Wert ist die Funktion aus. Der Server prüft beim Start und danach alle sechs Stunden die Liste.

- Jede Datei wird **genau einmal** übernommen (Tabelle `news_editions`). Die Fragen sind sofort freigegeben (Herkunft `ai`),
  weil die Ausgabe vorher geprüft und gemergt wurde. Danach gehören sie der Datenbank: Melden, Korrigieren und Entfernen laufen
  wie bei allen Fragen, eine erneut gelesene Datei ändert nichts.
- Eine Datei, die beim Übernehmen scheitert, wird beim nächsten Lauf wiederholt; schon angelegte Fragen gelten als Dublette.
- Eine Ausgabe, die schon abgelaufen ist, wird nicht mehr übernommen.

## Ablauf

Eine Frage ist **sechs Wochen nach dem Datum ihrer Wochenausgabe** abgelaufen (`questions.expires_at`), nicht ab dem Tag, an dem
sie übernommen wurde.

- Die Kategorie wird in **neuen Partien** nur angeboten, wenn mindestens 50 nicht abgelaufene Fragen da sind
  (`NEWS_MIN_FRESH_QUESTIONS`).
- Beim Ziehen der Fragen kommen abgelaufene nur dran, wenn eine **laufende Partie** sonst keine Runde füllen könnte.
- Abgelaufene Fragen bleiben in der Datenbank, in Statistik und Review sichtbar; sie wandern nicht in andere Kategorien.

## Spieler und Pflege

- Eingereicht werden aktuelle Fragen nicht; der Server lehnt das ab, auch von älteren App-Versionen.
- **Melden** geht wie überall, mit automatischer Sperre.
- **Korrektur vorschlagen** sperrt die Frage sofort, außer die Kategorie hätte danach weniger als 50 frische Fragen und würde nicht
  mehr angeboten; dann bleibt die Frage im Spiel. Der Vorschlag steht als Kommentar einer Meldung im Review; ein Admin
  korrigiert die Frage dort (Administration) und gibt sie wieder frei oder entfernt sie. Niemand sonst kann beurteilen, was
  stimmt, deshalb gibt es keine Abstimmung unter Spielern.
- Ältere App-Versionen zeigen die Kategorie ohne Icon an; Name und Fragen kommen vom Server. Eine Abhängigkeit von der
  App-Version gibt es nicht.
