# OpenQuiz

Open-Source-Variante eines rundenbasierten Quizduells: Kategorien, Duelle gegen Freunde oder
Zufallsgegner, Ranglisten, und ein Fragenkatalog, den die Community pflegt.

> Status: funktionsfähig, noch nicht in der Praxis erprobt. Die Android-App ist geschrieben, aber noch nicht
> kompiliert (siehe [docs/android.md](docs/android.md)).

## Umfang

- **Spiel:** 6 Runden à 3 Fragen, Kategorie aus 3 Angeboten, 20 s pro Frage, abwechselnd und asynchron.
- **Gegner:** Einladungslink für Freunde oder Zufallsgegner nach Elo. Gastzugang ohne E-Mail, Sicherung per Magic Link.
- **Community:** Spieler melden falsche Fragen, Autoren reichen Fragen ein und korrigieren, Reviewer geben frei, Admins verwalten alles.
- **Motivation:** XP, Level, Wochen- und Gesamtrangliste, Autoren-Rangliste, tägliche Serien.
- **Plattformen:** PWA (Web-Push) und Android-APK (Capacitor) mit zwei Varianten:
  `fdroid` (ohne Google-Bibliotheken, Abruf im Hintergrund) und `play` (mit FCM).

## Aufbau

```
packages/core    Reine Spiellogik in TypeScript, ohne I/O: Partie, Elo, Rollen, Meldungen, XP
packages/db      PostgreSQL-Migrationen
packages/server  Konten, Partien, Fragen, Review, Ranglisten, Benachrichtigungen (ohne Web-Framework)
apps/api         HTTP-API (Hono) und Auslieferung der Web-Oberfläche
apps/web         Oberfläche (SvelteKit, Single-Page-App/PWA)
apps/android     Android-Hülle (Capacitor) mit den Varianten fdroid und play
data/questions   Startfragen und Importformat
```

Weiterführend: [Betrieb](docs/deploy.md), [Last und Performance](docs/performance.md), [Android-App und Signieren](docs/android.md), [Versionen und Releases](docs/release.md).

## Standardserver

Die öffentliche Instanz läuft unter [www.openquiz.de](https://www.openquiz.de). Die Android-App verbindet sich
ohne weitere Einstellung mit ihr; eine eigene Instanz lässt sich in der App eintragen oder beim Bauen festlegen
(siehe [docs/android.md](docs/android.md)).

## Entwicklung

Voraussetzung: Node.js 24 oder neuer.

```bash
npm install
npm test          # Tests laufen gegen PGlite (Postgres im Prozess), kein Docker nötig
npm run typecheck
```

Gegen ein echtes PostgreSQL testen (legt eine Wegwerf-Datenbank im Dev-Postgres an und löscht sie danach):

```bash
docker compose -f docker-compose.dev.yml up -d
npm run test:pg
```

Lokal starten (Postgres und Mailpit aus `docker-compose.dev.yml`, Einstellungen in `.env` im Projektordner):

```bash
scripts/dev.sh start   # API auf Port 3000, Weboberfläche auf Port 5173, beide laden Codeänderungen neu
```

`scripts/dev.sh stop`, `restart`, `status` und `logs` steuern die Server; ihre Ausgabe liegt in `.logs/`.
Im Vordergrund geht es auch einzeln mit `npm run dev:api` und `npm run dev:web`.

## Lizenz

- Code: [AGPL-3.0-or-later](LICENSE)
- Fragen: CC BY-SA 4.0 (kompatibel zur Open Trivia DB)

## Lizenz

Code: AGPL-3.0-or-later (siehe `LICENSE`). Fragen unter `data/questions`: CC BY-SA 4.0.
