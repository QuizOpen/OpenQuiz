# Wochenausgaben werden einmal übernommen, danach gehören die Fragen der Datenbank

Die Fragen der Kategorie „Aktuelles (KI)“ kommen jede Woche als Datei aus einem Branch im Repository. Der Server übernimmt jede Datei genau einmal ([Aktuelles (KI)](../aktuelles.md)); danach sind die Fragen gewöhnliche Zeilen in der Datenbank. Melden, Korrigieren, Sperren und Entfernen laufen über die vorhandene Oberfläche, und der Ablauf nach sechs Wochen steht als `expires_at` an der Frage.

Die Datei bleibt die Quelle für neue Fragen, nicht für den Zustand bestehender: Sie wird nie erneut abgeglichen.

## Considered Options

- **Dateien bei jedem Lauf abgleichen** (die Datei ist die Wahrheit): verworfen. Eine im Review korrigierte oder entfernte Frage käme mit dem nächsten Lauf zurück, weil der Import Dubletten am Text der aktuellen Fassung erkennt. Admins müssten jede Korrektur im Repository nachziehen.
- **Fragen nur im Repository pflegen, ohne Meldung und Admin**: verworfen. Fehler fielen erst nach dem nächsten Wochen-PR auf, und Spieler könnten nichts melden.
- **Eigene Tabelle und Auswahl für aktuelle Fragen**: verworfen. Auswahl, Statistik, Meldungen und Review müssten doppelt gebaut werden. Zwei Spalten und eine Regel in der Kategorieliste reichen.

## Folgen

- Eine fehlerhafte Wochenausgabe lässt sich nicht durch eine neue Datei mit demselben Namen berichtigen. Die Fragen müssen im Admin-Bereich korrigiert oder entfernt werden.
- Bricht eine Übernahme mitten in der Datei ab, setzt der nächste Lauf fort; schon angelegte Fragen gelten dann als Dubletten. Bearbeitet ein Admin in diesem Fenster eine davon, käme die ursprüngliche Fassung als neue Frage zurück. Das Fenster ist klein und wird hingenommen.
- Abgelaufene Fragen bleiben stehen. Sie zählen nicht für das Angebot der Kategorie und kommen nur noch als Ersatz in laufenden Partien dran.
- Spieler können in der Kategorie nichts einreichen, und ein Korrekturvorschlag sperrt die Frage, statt einen Beitrag zur Abstimmung unter Spielern anzulegen.
