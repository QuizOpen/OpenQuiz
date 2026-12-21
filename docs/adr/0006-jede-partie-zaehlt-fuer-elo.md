# Jede beendete Partie zählt für Elo

Elo ändert sich nach jeder Partie mit Ergebnis, egal wie sie gestartet wurde: Zufallsgegner, Einladungslink, Freund, Clubherausforderung oder Revanche. Vorher zählten nur Zufallspartien. Die Rechnung bleibt dieselbe (K = 32, Sieg 1, Unentschieden 0,5). Abgebrochene Partien haben kein Ergebnis und ändern nichts ([ADR 0003](0003-frueher-verfall-wird-nicht-gewertet.md)); Aufgabe und Verfall nach der ersten gemeinsamen Runde zählen wie bisher als Niederlage.

## Considered Options

- **Nur Zufallspartien** (bisher): verworfen. Wer meist mit Freunden und im Club spielt, hatte keine Spielstärke, und die Gesamtrangliste bildete nur einen Teil des Spiels ab.
- **Freundespartien mit kleinerem K-Faktor**: verworfen, weil es eine zweite Zahl erklärt, ohne das Hauptproblem zu lösen.

## Folgen

- Wer sich den Gegner selbst aussucht, kann Elo absichtlich verschieben: ein Freund oder ein zweites Konto verliert mit Absicht. Die Gesamtrangliste ist damit leichter zu manipulieren als bei Zufallsgegnern. Eine Gegenmaßnahme gibt es bisher nicht.
- Die Gegnersuche stützt sich weiter auf Elo; ein verschobener Wert führt dort zu unpassenden Gegnern.
- Frühere Partien werden nicht nachgerechnet. Elo ändert sich erst ab dem Stand dieser Entscheidung.
- Das Ergebnis zeigt die Elo-Änderung in jeder Partie, bei Freundespartien ohne Label davor.
