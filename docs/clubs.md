# Clubs: gegen Freunde antreten

Status: **umgesetzt.** Wo die [Oberfläche](oberflaeche.md) etwas anders festlegt als die Skizzen unten, gilt sie. Anlass ist Spieler-Feedback nach einem Modus, um gegen Freunde anzutreten. Begriffe: [Glossar](../GLOSSARY.md#clubs). Zur Zählregel: [ADR 0004](adr/0004-clubwertung-zaehlt-jede-partie.md).

## Leitgedanke

Wer in keinem **Club** ist, sieht fast nichts davon. Es gibt keine neue Navigationsleiste, keinen neuen Abschnitt auf der Startseite und keine neue Art zu spielen: Eine aus dem Club gestartete Partie ist eine **Freundespartie**, gewertet wird nebenbei.

## Regeln

### Club und Mitglieder

- Gründen kann nur ein registrierter **Spieler**, beitreten auch ein **Gast**.
- Ein Spieler kann in bis zu **10 Clubs** sein, ein Club hat höchstens **30 Mitglieder**.
- Der Clubname folgt den Regeln des Spitznamens (3 bis 24 Zeichen, Wortfilter, reservierte Namen), darf aber mehrfach vorkommen.
- Beim Gründen wird eine **Fragensprache** gewählt. Sie gilt für alle Partien, die aus dem Club gestartet werden.
- Es gibt einen **Clublink** pro Club. Jedes Mitglied darf ihn teilen; wer ihn öffnet, tritt ohne Freigabe bei.

### Einladen aus der Freundesliste

- Jedes Mitglied kann einen **Freund** in den Club einladen (**Clubeinladung**). Mitglied wird der Freund erst, wenn er annimmt: Freundschaften sind einseitig, sonst könnte jeder frühere Gegner ihn in seinen Club setzen.
- Je Club und Eingeladenem gibt es eine Einladung. Wird sie abgelehnt, sieht der Einladende weiter „Eingeladen“, und aus diesem Club kann niemand erneut fragen.
- Die Grenzen (30 Mitglieder, 10 Clubs) gelten beim Annehmen. In einen Club, der schon voll ist, lässt sich nicht einladen.
- Wird ein **Gast** in ein bestehendes Konto übernommen, kann es danach über der Grenze von 10 Clubs liegen, ebenso über der Grenze gleichzeitiger Partien. Es behält alles und kann erst wieder unter der Grenze beitreten oder neu beginnen.
- Eine offene Einladung verfällt, wenn der Einladende den Club verlässt, der Club aufgelöst wird oder einer den anderen blockiert.
- Tritt der Eingeladene bei, auch über den Clublink, ist die Einladung erledigt. Wird er später entfernt, kann er neu eingeladen werden.
- Eine neue Einladung löst eine Benachrichtigung aus, von derselben Person höchstens eine am Tag: Freundschaften sind einseitig, und mit neuen Clubs ließe sich sonst beliebig oft klingeln. Die Einladung selbst steht in jedem Fall auf der Startseite.
- Android-Apps bauen den Text ihrer Benachrichtigungen selbst. Sie melden dem Server deshalb, welche Arten sie kennen (`version` am FCM-Token, `v` beim Abruf des Postfachs); ältere bekommen diese nicht. Eine neue Art braucht dort die nächste Version.

### Gründer

- Er kann umbenennen, den Clublink erneuern, Mitglieder entfernen und den Club auflösen.
- Beim **Entfernen** wird der Clublink automatisch erneuert, sodass der alte Link nicht wieder hineinführt. Mit dem neuen Link ist ein Wiedereintritt möglich.
- Verlässt er den Club oder löscht er sein Konto, folgt das dienstälteste Mitglied, bevorzugt ein registriertes. Nur so kann ein Gast Gründer werden.
- Ein leerer Club verschwindet.

### Wertung

- **Ligapunkte:** Sieg 3, Unentschieden 1, Niederlage 0. Eine **Aufgabe** zählt als Sieg und Niederlage, ein **Abbruch** gar nicht.
- Es zählt **jede Partie zwischen zwei Mitgliedern**, egal ob Herausforderung, Revanche, Einladungslink oder Zufallspartie, und egal in welcher Sprache.
- Sie zählt in jedem Club, in dem **beide beim Ende der Partie** Mitglied sind. Rückwirkend zählt nichts.
- Je Club zählen zwischen zwei Mitgliedern nur die **ersten 3 Partien pro Woche**. Weitere sind möglich, bringen aber keine Ligapunkte.
- Die Woche ist die der Wochenrangliste (Montag 0 Uhr), eine Partie gehört zu der Woche, in der sie endet.
- Wer austritt, entfernt wird oder sein Konto löscht, verschwindet aus der Rangliste. Die anderen **behalten** ihre Punkte aus Partien gegen ihn. Bei Wiedereintritt sind die eigenen Punkte wieder da.
- Ranglisten: **Diese Woche** und **Gesamt** (Summe aller gewerteten Ligapunkte). Gleiche Punktzahl heißt gleicher Platz; wer keine Punkte hat, hat keinen Platz („–“).
- Elo, XP und Serie ändern sich durch Clubs nicht.

### Gegeneinander spielen

- „Spielen“ startet sofort eine Freundespartie in der Clubsprache, der Herausforderer ist zuerst am **Zug**. Läuft zwischen beiden schon eine Freundespartie, führt der Knopf dorthin.
- Die Herausforderung aus dem Club kann **abgelehnt** werden wie eine **Revanche**, solange man keine Frage beantwortet hat.
- Haben sich zwei Mitglieder blockiert, bleiben beide im Club und in der Rangliste, ohne „Spielen“ zueinander.
- Die Partie-Limits (Gäste 5, registriert 30) gelten unverändert.
- Für Clubpartien gibt es keine eigenen Benachrichtigungen. Die einzige, die zu Clubs gehört, meldet eine **Clubeinladung**.

## Oberfläche

Die Skizzen zeigen Inhalt und Anordnung, nicht die Gestaltung.

### Startseite: Karte „Deine Clubs“

```
┌ Deine Clubs                 diese Woche ┐
│ Familie        2. von 6 · 9 Punkte    › │
│ Büro           1. von 4 · 6 Punkte    › │
└─────────────────────────────────────────┘
┌ Diese Woche ┐ ┌ Gesamt ──┐   Ranglisten-Karte wie heute
```

- Eigene Karte unter „Dein Stand“ ([oberflaeche.md](oberflaeche.md)), **immer aufgeklappt**, sobald man in mindestens einem Club ist: höchstens drei Zeilen, dann „Alle Clubs ›“.
- Je Club eine Zeile mit Stand **dieser Woche**; die Zeile führt zur Clubseite. Ohne Punkte in dieser Woche steht „– · 0 Punkte“.
- **Ohne Club** gibt es weder die Karte noch ein „0 Clubs“: Die Startseite sieht aus wie heute.
- Die Ranglisten-Karte bleibt unverändert. Eine dritte Kachel „Club“ war vorgesehen und ist verworfen: Die Liste wäre nur nach einem Tipp sichtbar gewesen, und drei Kacheln passen auf schmale Handys nicht.
- Anders als die globalen Ranglisten braucht die Club-Wertung keine Mindestzahl an Partien.

### Seite „Gegen Freund spielen“

- In der Zeile jedes Freundes öffnet „⋯“ ein Menü: die eigenen Clubs zum Einladen (mit „Eingeladen“, „Ist dabei“ oder „Voll“, wo das nicht geht) und darunter „Freund entfernen“. Ohne Club steht dort nur „Freund entfernen“.
- Mit Clubs: oben eine Liste der eigenen Clubs mit Rang und Punkten dieser Woche wie auf der Startseite, darunter wie heute Freunde und persönlicher Link.
- Ohne Club: unter dem persönlichen Link eine kleine Karte „Club gründen“ mit einem Satz Erklärung, damit das Teilen des Links nicht nach unten rutscht. Kommt man über „Deine Clubs“ im Benutzermenü, steht sie ganz oben. Gäste bekommen dort den Hinweis, zuerst ihr Konto zu sichern.

### Startseite: Karte „Einladungen“

Offene Clubeinladungen stehen unter „Du bist dran“, je Einladung mit Einladendem, Clubname, Zahl der Mitglieder, Fragensprache und den Knöpfen „Beitreten“ und „Ablehnen“. Nach dem Beitreten öffnet sich die Clubseite. Ohne Einladung fehlt die Karte.

### Clubseite

```
Familie · Deutsch                    [Einladen]
Sieger der Vorwoche: Ben · 14 Punkte

[Diese Woche] [Gesamt]
Sieg 3, Unentschieden 1. Je Gegner zählen 3 Partien pro Woche.
1.  Anna      12 Punkte              [Spielen]
2.  Du         9 Punkte
3.  Ben        4 Punkte              [Zur Partie]
–   Cleo       0 Punkte              [Spielen]

[Club verwalten]   [Club verlassen]
```

- Die Rangliste ist zugleich die Mitgliederliste; eine zweite Ansicht gibt es nicht.
- Die Zeile unter den Umschaltern erklärt die Wertung, ohne dass man sie anderswo nachlesen muss.
- **Sieger der Vorwoche** ist, wer in der abgelaufenen Woche die meisten Ligapunkte im Club geholt hat. Bei Gleichstand stehen alle da („Ben und Anna · je 14 Punkte“). Hat niemand gepunktet, fehlt die Zeile. Berücksichtigt werden nur aktuelle Mitglieder.
- Direkt nach dem Gründen steht der Clublink groß oben, wie beim persönlichen Link.
- **Verwaltung:** eine eigene Seite hinter „Club verwalten“ unten auf der Clubseite (umbenennen, Link erneuern, Mitglieder entfernen, auflösen). Knopf und Seite sieht nur der Gründer. Entfernen, Verlassen und Auflösen fragen nach.

### Beitrittsseite

Zeigt Clubname, Fragensprache und Zahl der Mitglieder, mit „Beitreten“. Ohne Konto entsteht wie beim Einladungslink automatisch ein Gast. Wer schon Mitglied ist, landet auf der Clubseite. Eigene Meldungen gibt es für: Club voll, schon in 10 Clubs, Link gilt nicht mehr.

### Ergebnis einer Partie

Je gemeinsamem Club eine Zeile mit Sprung zur Clubseite: „Familie: +3 Ligapunkte“ oder „Büro: diese Woche schon 3 Partien gewertet“.

## Technik

### Daten

| Tabelle | Inhalt |
| --- | --- |
| `clubs` | Name, Sprache, Code des Clublinks (eindeutig), Gründer, Gründungszeit |
| `club_members` | Club, Konto, Beitrittszeit |
| `club_results` | Club, Partie, Konto, Gegner, Punkte (leer = über der Wochengrenze), Ende der Partie |
| `club_invitations` | Club, Einladender, Eingeladener, Zeitpunkt, Zeitpunkt der Absage |
| `games` (neue Spalte) | Kennzeichen „aus dem Club gestartet“, macht die Partie ablehnbar |

- `club_results` wird bei der Abrechnung der Partie geschrieben, in derselben Transaktion wie XP. Die Mitgliedschaft wird dabei einmal geprüft und nicht später nachgerechnet.
- Vor dem Zählen der Wochengrenze hält die Transaktion beide Konten fest (`FOR UPDATE`), sonst gelten zwei gleichzeitig endende Partien beide als dritte.
- Ranglisten sind die Summe über `club_results`, eingeschränkt auf aktuelle Mitglieder. Sortiert wird nach Punkten, Beitrittszeit und `id` (eindeutig, siehe [Coding Standards](../CODING_STANDARDS.md)).
- Wochenbeginn kommt aus `weekStart` in `packages/core`, Zeit aus `deps.now()`.

### Schnittstellen

| Route | Zweck |
| --- | --- |
| `GET /api/clubs` | eigene Clubs mit Wochenstand (Startseite und „Gegen Freund spielen“) |
| `POST /api/clubs` | gründen |
| `GET /api/clubs/:id` | Clubseite, nur für Mitglieder |
| `PATCH /api/clubs/:id` | umbenennen |
| `DELETE /api/clubs/:id` | auflösen |
| `DELETE /api/clubs/:id/members/:accountId` | entfernen oder selbst austreten |
| `POST /api/clubs/:id/link` | Clublink erneuern |
| `POST /api/clubs/:id/members/:accountId/game` | herausfordern |
| `GET /api/club-invites/:code` | Vorschau der Beitrittsseite |
| `POST /api/club-invites/:code/join` | beitreten |
| `GET /api/friends/:accountId/clubs` | eigene Clubs mit dem, was mit diesem Freund geht (Menü in der Freundesliste) |
| `POST /api/clubs/:id/invitations` | Freund einladen |
| `GET /api/club-invitations` | offene Einladungen an mich (Startseite) |
| `POST /api/club-invitations/:id/accept` | Einladung annehmen |
| `POST /api/club-invitations/:id/decline` | Einladung ablehnen |

Ablehnen läuft über die bestehende Route der Revanche (`/api/games/:id/rematch/decline`): Die Android-App bringt ihre Oberfläche mit, ältere Versionen sollen weiter funktionieren. Sie kennen keine Clubs, sehen Clubpartien aber als gewöhnliche Freundespartien.

### Stellen, die leicht vergessen werden

- **Gast wird Konto** (`AccountTransfer`): Mitgliedschaften, Gründerrolle, `club_results` (Konto und Gegner) und `club_invitations` (beide Seiten) übertragen. Sind beide im selben Club, bleibt die ältere Mitgliedschaft. Ergebnisse, die dadurch gegen sich selbst gingen, entfallen. Ein Test verlangt jede neue Spalte mit Verweis auf `accounts`.
- **Konto löschen:** Mitgliedschaften entfernen, Gründerrolle weitergeben; die Ergebnisse der anderen bleiben.
- **Android-Links:** Der Clublink liegt unter `/club/join/<code>`, nicht unter `/join/`. Ältere App-Versionen fangen `/join/` ab und könnten ihn nicht öffnen. Die neue App braucht den Pfad im Manifest und in `app-link.ts`.
- **Texte:** Fehlermeldungen mit englischer Fassung in `messages.ts`, `README.md` und `README.de.md`, Spielregeln-Seiten, Datenschutzerklärung (Mitglieder sehen Spitzname, Avatar und Ligapunkte), [datenbank.md](datenbank.md).

## Ausbaustufen

1. **Clubs spielbar:** Gründen, beitreten, verwalten, Clubseite mit beiden Ranglisten, Herausforderung mit Ablehnen, Wertung beim Partie-Ende, Karte „Deine Clubs“ auf der Startseite, App-Links, Datenschutz und README.
2. **Rückmeldung:** Zeile im Partie-Ergebnis und Sieger der Vorwoche. Beides liest nur `club_results`, nachzutragen ist nichts.

Die Wertung gehört in Stufe 1, weil nichts rückwirkend zählt.

## Zusammenspiel mit dem Dranbleiben-Konzept

Das Konzept „Dranbleiben, ohne zu nerven“ ([motivation.md](motivation.md)) berührt dieselben Bildschirme. Wie Startseite und Partie-Ergebnis beides aufnehmen, ohne voll zu werden, steht in [oberflaeche.md](oberflaeche.md).

Flamme und Rahmen erscheinen überall, wo ein Avatar steht: Clubseite und Vorwochensieger liefern Serie und Avatar der Mitglieder mit.

## Nicht in diesem Konzept

Club gegen Club, Chat, Clubbilder, Benachrichtigungen über Clubpartien und Ranglisten, Beitrittsanfragen, Moderationsansicht für Clubnamen.

## Bewusst in Kauf genommen

- Wer gegen viele Mitglieder spielt, kann mehr Punkte holen: Die Grenze gilt je Gegner, nicht insgesamt.
- Mit einem Zweitkonto im Club lassen sich bis zu 9 Punkte pro Woche und Club holen. Der Gründer kann es entfernen.
- Ein öffentlich geposteter Clublink lässt Fremde herein, bis der Gründer ihn erneuert.
