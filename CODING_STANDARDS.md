# Coding Standards

Regeln für den Review. Was sich mechanisch prüfen lässt, prüfen Typprüfung, Tests und der Pre-Commit-Hook (`npm run check`); hier steht nur, was Urteilsvermögen braucht.

## Zeit kommt aus `deps.now()`

Zeitstempel, nach denen sortiert oder gefiltert wird, setzt der Service mit `deps.now()` und übergibt sie als Parameter, wie es `INSERT … created_at` in `questions/service.ts` und `auth/login.ts` tun. Den Spaltenstandard `DEFAULT now()` nimmt nur, was niemand sortiert oder vergleicht (etwa `schema_migrations.applied_at`). Für Test-Helfer, die direkt in die Datenbank schreiben, gilt dasselbe: `makeAccount` in `packages/server/test/helpers.ts` vergibt feste, aufsteigende Zeiten.

Warum: Die Tests laufen gegen PGlite, das `now()` nur auf Millisekunden auflöst. Zwei schnell nacheinander angelegte Zeilen bekommen dieselbe Zeit, und ein Test, der ihre Reihenfolge prüft, wird zufällig rot. Mit `deps.now()` steuert der Test die Uhr (`env.clock`) und die Reihenfolge ist festgelegt.

## Fehlermeldungen brauchen eine englische Übersetzung

Jeder Text, den ein Spieler vom Server sieht (Fehlermeldungen, Push-Texte), steht im Katalog `packages/server/src/messages.ts`: der deutsche Text als Schlüssel, die englische Fassung als Wert, eingesetzte Werte als `{name}` (`new QuestionError('limit_reached', 'Du hast schon {limit} Beiträge …', { limit })`). Fehlerklassen nehmen nur Katalog-Schlüssel an; eine Meldung ohne Eintrag kompiliert nicht, ein neuer Fehlercode braucht seinen HTTP-Status in `ERROR_STATUS` (`packages/server/src/errors.ts`). Im Review geht es darum, ob die Übersetzung inhaltlich stimmt und ob Werte als Platzhalter statt fest im Text stehen ([ADR 0002](docs/adr/0002-meldungskatalog.md)).

## GET-Routen ändern keinen Zustand, außer das Abrufen ist selbst die Handlung

Was die Oberfläche per `GET` holt, startet, verbraucht oder vergibt nichts: keinen Timer, keinen Spielzug, kein XP. Die Oberfläche fragt per Polling und beim Neuladen ab, oft ohne dass jemand hinsieht. Zustandswechsel gehören in `POST`/`PUT`/`DELETE`. Unsichtbare Nebenwirkungen wie `last_seen_at` sind erlaubt.

Die eine Ausnahme ist `GET /games/:id/question`: Wer den Fragetext sieht, steht ab dann unter Zeitdruck, sonst ließe sich die Antwort nachschlagen. Deshalb startet der Abruf den Timer. Solche Routen ruft die Oberfläche nur nach einer ausdrücklichen Handlung auf (Knopf „Zug starten“), nie aus Polling oder `onMount`. Auf der Spielseite wacht darüber `apps/web/src/lib/turn.ts` (getestet in `apps/web/test/turn.test.ts`). Im Review heißt das: Jeder neue Aufruf dieser Route hängt an einem Klick.

Warum: Das Polling der Spielseite hat diese Route aufgerufen. Nachdem der Gegner gezogen hatte, lief die Runde im offenen Tab mit Countdown los, ohne dass der Spieler sie angenommen hatte.

## Sortierungen sind eindeutig

Jedes `ORDER BY`, dessen Reihenfolge jemand sieht oder ein Test prüft (Ranglisten, Warteschlangen, Listen mit `LIMIT`/`OFFSET`), endet auf einer eindeutigen Spalte, meist der `id`. Bei Gleichstand ist die Reihenfolge sonst nicht festgelegt: Plätze springen zwischen zwei Abrufen, Seiten überlappen, Tests werden zufällig rot. Für Zeitstempel als Sortierschlüssel gilt zusätzlich der Abschnitt „Zeit kommt aus `deps.now()`“.

## Entscheidungen über Beiträge: Handelnder kann der Autor sein

Code, der einen Beitrag (`contributions`) annimmt, ablehnt oder seinen Status setzt, deckt den Fall ab, dass der Handelnde selbst der Autor ist: im Code und mit einem Test. Die Datenbank verbietet `reviewer_id = author_id` (Vier-Augen-Prinzip, [ADR 0001](docs/adr/0001-vier-augen-prinzip.md)). Ein Pfad, der das vergisst, endet mit einem 500er statt mit einer Regel.

Warum: Der Statuswechsel im Admin-Bereich trug den Admin als Prüfer seiner eigenen Frage ein und scheiterte an `contributions_check`.
