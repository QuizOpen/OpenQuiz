# Last und Performance

Wie viele Spieler eine Instanz trägt, wo die Grenze liegt und was sie verschieben würde. Stand: Lasttest vom
8. Dezember 2026 auf `main` nach #19 und #21.

## Ergebnis

Ein API-Prozess trägt etwa **2.000 gleichzeitig aktive Spieler** mit Antwortzeiten im zweistelligen
Millisekundenbereich; zwischen 2.500 und 3.000 kippt es. Grenze ist die CPU des einen Node-Prozesses (ein Kern),
nicht die Datenbank: Postgres nutzte unter Volllast rund 3 von 32 Kernen. Mehr Spieler brauchen also vor allem
mehr API-Prozesse (siehe „Offene Optimierungen“).

| Gleichzeitig aktive Spieler | Anfragen/s | API-CPU | Postgres-CPU | p95 Antwortzeit | Fehler |
| --- | --- | --- | --- | --- | --- |
| 1.000 | 207 | 25–35 % | 40–70 % | 8–18 ms (Kategoriewahl 35 ms) | 0 |
| 2.000 | 417 | 40–75 % | 70–170 % | 8–19 ms (Kategoriewahl 30 ms) | 0 |
| 3.000 | 758 | 60–112 % | 110–310 % | 1–3 s (Kategoriewahl 3,7 s) | 0 |
| 4.000 | 815 | ~110 % | 120–360 % | 2–16 s | 49 |
| 8.000 | 905 | ~120 % | ~290 % | bis 60 s | 1.836 |

100 % CPU = ein Kern. Bei 3.000 überlastet der Einstieg (alle öffnen die App und spielen ihren Zug fast
gleichzeitig), danach fängt sich der Server (API-CPU 60 %). Die Fehler ab 4.000 sind abgewiesene oder abgebrochene
Verbindungen; im API-Log stand kein Serverfehler.

Höchstdurchsatz einzelner Endpunkte (64 gleichzeitige Anfragen ohne Pause, ein Prozess):

| Endpunkt | Anfragen/s |
| --- | --- |
| `GET /api/games` (Partienliste) | 450–550 |
| `GET /api/games/:id` | 1.200–1.500 |
| `GET /api/leaderboards/weekly` | ~1.300 |
| `GET /api/me` | ~1.500 |
| `GET /api/notifications` | 1.500–2.300 |

## Wie gemessen wurde

- **Daten:** 10.000 Spieler mit Sitzung, 30.000 laufende Partien (über die API angelegt), 150.000 beendete,
  2 Mio. Einträge in `seen_questions`, alle mitgelieferten Fragen (18.400), Datenbank 766 MB.
- **Server:** API wie in Produktion (`NODE_ENV=production node --import tsx src/server.ts`, ein Prozess, Pool 20),
  Postgres 16 aus `docker-compose.dev.yml` (vor dem Wechsel auf 19).
- **Last:** virtuelle Spieler mit dem Verhalten der Weboberfläche. Beim Öffnen der App `/me`, Partienliste, beide
  Ranglisten und Postfach; auf der Startseite die Partienliste alle 15 s; ist man dran, mit 70 % ein Zug
  (Kategorie, drei Fragen mit 2–8 s Bedenkzeit); danach auf der Spielseite warten (Abfrage alle 4 s, wachsend bis
  30 s). Das ergibt etwa 0,2 Anfragen/s pro Spieler. In einem rundenbasierten Spiel sind die meisten Spieler
  seltener aktiv, die Zahlen sind also eher vorsichtig.
- **Seither entfallen:** Die Abfrage auf der Spielseite, während der Gegner am Zug ist (die Live-Anzeige seiner
  Antworten), gibt es nicht mehr; nur eine offene Einladung wird noch abgefragt. Der Lasttest enthält sie noch,
  seine Zahlen sind also eher vorsichtig.
- **Einschränkungen:** Lastgenerator, API und Postgres liefen auf demselben Rechner (32 Kerne, WSL2), daneben die
  Dev-Server anderer Worktrees. Absolute Zahlen gelten für diesen Rechner; die Verhältnisse (API-Prozess als Grenze,
  Postgres mit Luft) sind übertragbar. Der Lastgenerator war nie der Engpass (Verzögerung seiner Ereignisschleife
  höchstens 57 ms).

## Wofür die API ihre Rechenzeit braucht

CPU-Profil (`node --cpu-prof`) bei 2.500 Spielern, Anteile an der Zeit, in der der Prozess arbeitet:

| Anteil | Wofür |
| --- | --- |
| ~23 % | Schreiben auf Sockets (Antworten, Abfragen an Postgres); teils WSL |
| ~19 % | Zeilen aus Postgres lesen (`pg` `parseRow`), vor allem der JSON-Spielzustand; die Partienliste lädt bis zu 100 davon |
| ~6 % | zod: Schemas werden in den Routen bei jeder Anfrage neu gebaut |
| ~5 % | Datum: `dayKey`, `weekStart`, `offsetMinutes` erzeugen bei jedem Aufruf ein neues `Intl.DateTimeFormat` |
| ~3 % | Speicherbereinigung |

## Offene Optimierungen

Nach erwartetem Nutzen sortiert. Bereits umgesetzt sind die Punkte der Bewertung vorher: Partienliste ohne
Abfrage pro Partie, Polling nur bei sichtbarem Tab, `last_seen_at` gedrosselt, Inaktivitätsjob vorgefiltert (#19);
Push im Hintergrund, Pool 20, Indizes, Aufräumen abgelaufener Sitzungen, schlanke Kategoriewahl,
Ranglisten-Cache (#21).

1. **Mehrere API-Prozesse.** Node-Cluster in `apps/api/src/server.ts` oder mehrere `app`-Container hinter Caddy.
   Größter Hebel, weil Postgres Luft hat; der Pool pro Prozess (`DATABASE_POOL_SIZE`) muss mit der Zahl der
   Prozesse unter `max_connections` (100) bleiben. Voraussetzung: Die Hintergrundjobs (`every(…)` in `server.ts`)
   laufen dann nur in einem Prozess, sonst arbeitet jeder dieselben Partien ab. Der Ranglisten-Cache gilt pro
   Prozess, das ist unkritisch.
2. **`Intl.DateTimeFormat` pro Zeitzone einmal anlegen** (`packages/core/src/progression.ts`). Wenig Aufwand,
   etwa 5 % CPU.
3. **zod-Schemas aus den Routen ziehen** (`apps/api/src/app.ts`: `z.object(…)` in Handlern, `gameId`/`uuid`).
   Wenig Aufwand, etwa 6 % CPU.
4. **Partienliste ohne vollständigen Spielzustand.** Punktestand und wer am Zug ist per SQL aus dem JSON lesen oder
   beim Speichern als Spalten ablegen; der teuerste Lese-Endpunkt (450–550 Anfragen/s).
5. **Spielbare Kategorien zwischenspeichern** (`playableCategories` in `packages/server/src/games/service.ts`). Jeder
   Partiestart zählt per `GROUP BY` alle freigegebenen Fragen der Sprache; beim Anlegen der Testdaten schafften
   Partie anlegen und beitreten zusammen nur etwa 180 Anfragen/s. Im Alltag selten, bei einem Ansturm auf
   Zufallspartien spürbar.

Nach Änderungen an einem dieser Punkte lohnt ein neuer Lasttest nach dem Muster oben, damit diese Tabelle stimmt.
