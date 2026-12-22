# Bilder der Bildfragen liegen im Repository

Die Bilddateien liegen unter `data/images` und gehen mit dem Docker-Image auf den Server; die Datenbank merkt sich nur Name, Maße und Lizenzangaben. Bildfragen legt nur das Projekt an, deshalb reicht der Weg, den Textfragen aus Dateien ohnehin gehen: Jedes Bild ist im Pull Request zu sehen, es braucht keine zweite Sicherung, und wer selbst betreibt, bekommt die Bilder mit dem Update.

Der Dateiname folgt aus dem Inhalt. Er verrät nichts über das Motiv, und ein geändertes Bild bekommt einen neuen, sodass Browser und App es unbegrenzt zwischenspeichern dürfen.

## Considered Options

- **In der Datenbank** (`bytea`): verworfen. Ein Bild ließe sich ohne Release tauschen, aber die tägliche Sicherung wüchse vierzehnfach mit, und neue Bilder kämen nur als Binärdaten in Migrationen auf bestehende Instanzen.
- **Eigenes Bild-Repository**, aus dem der Build einen festen Stand holt: verworfen. Das App-Repository bliebe klein, dafür bräuchte jedes Bildpaket zwei Pull Requests und der Build einen Zugriff nach außen.
- **Links auf Wikimedia Commons**: ausgeschlossen. Der Dateiname dort verrät die Lösung, und die IP-Adresse der Spieler ginge an Dritte.

## Folgen

- Die Git-Historie wächst dauerhaft, auch um später ersetzte Bilder (geschätzt 100 MB bei 1000 Bildern zu je 100 KB). Deshalb die Obergrenze von 300 KB je Datei.
- Ein Bild zu tauschen oder seine Angaben zu berichtigen braucht ein Release mit Migration. Text, Antworten, Alternativtext, Melden und Sperren laufen weiter in der App.
- Ein Upload durch Spieler ginge so nicht; dafür müsste die Ablage neu entschieden werden.
