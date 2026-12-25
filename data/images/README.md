# Bilder der Bildfragen

Jedes Bild liegt hier genau einmal, für alle Sprachen. Die App liefert es unter `/images/<Name>` aus, nie über einen
Link auf fremde Server: Der Dateiname dort verriete die Lösung, und die IP-Adresse der Spieler ginge an Dritte. Bildfragen
legt nur das Projekt an; einen Upload gibt es nicht ([Konzept](../../docs/fragetypen.md), [ADR 0008](../../docs/adr/0008-bilder-im-repository.md)).

## Die Datei

`packages/server/test/question-files.test.ts` prüft das:

- WebP, höchstens 300 KB (jedes Bild bleibt für immer in der Git-Historie).
- Name: die ersten 32 Zeichen der SHA-256-Summe des Inhalts.
  ```bash
  cp bild.webp "data/images/$(sha256sum bild.webp | cut -c1-32).webp"
  ```
- Ohne EXIF- und XMP-Angaben, denn darin stehen oft Titel und Urheber. `cwebp` übernimmt von sich aus keine.
- Jede Datei hier gehört zu mindestens einer Frage.

## Die Angaben

Sie stehen bei der Frage in `data/questions` (`image`, siehe [dort](../questions/README.md#bildfragen)). Erlaubte
Lizenzen (`packages/core/src/images.ts`): `PD` (gemeinfrei), `CC0 1.0`, `ODbL 1.0`, `CC BY` und `CC BY-SA`
(1.0 bis 4.0, auch Länderfassungen wie `CC BY-SA 3.0 de`). Nichts mit Verbot kommerzieller Nutzung oder Bearbeitung.

Während der Frage stehen Urheber und Lizenz am Bild, wo die Lizenz es verlangt, also nicht bei `PD` und `CC0 1.0`.
Titel, Quelle und Lizenzlink kommen erst nach der Antwort. Verrät schon der Name des Urhebers die Lösung und verlangt
die Lizenz seine Nennung, eignet sich das Bild nicht.

Fotos für Zoomfragen haben zusätzlich einen Startpunkt (`focus`): die Stelle, an der der Ausschnitt beginnt. Sie sind
bis 1440 px groß, weil zu Beginn nur ein Sechstel davon zu sehen ist.

Wappen und Markenlogos haben zusätzlich rechtliche Grenzen, die nichts mit der Bildlizenz zu tun haben: was
aufgenommen werden darf und warum sie nicht in Store-Grafiken gehören, steht in
[ADR 0009](../../docs/adr/0009-wappen-und-markenlogos.md). Stadtpläne aus OpenStreetMap tragen `© OpenStreetMap` als
Urheber und die Lizenz `ODbL 1.0`, damit beides schon während der Frage am Bild steht.

## Bestehende Instanzen

Wie Textfragen: Eine neue Datenbank lädt die JSON-Dateien selbst, bestehende bekommen neue Fragen über eine Migration
(Zeilen in `images`, `questions` und `question_versions`; doppelt ist eine Frage nur bei gleichem Text **und** gleichem
Bild). Ein Bild auszutauschen heißt: neue Datei, neue Zeile in `images`, neue Fassung der betroffenen Fragen, alles in einer
Migration. Falsche Angaben zu einem Bild korrigiert ebenfalls eine Migration.
