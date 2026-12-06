# OpenQuiz

Open-Source-Variante eines rundenbasierten Quizduells: Kategorien, Duelle gegen Freunde oder
Zufallsgegner, Ranglisten, und ein Fragenkatalog, den die Community pflegt.

> Status: Im Aufbau. Fertig ist das Fundament (Spielregeln, Elo, Rollen, Meldungen, Datenbankschema).
> Oberfläche, Server und die Android-App folgen.

## Geplanter Umfang

- **Spiel:** 6 Runden à 3 Fragen, Kategorie aus 3 Angeboten, 20 s pro Frage, abwechselnd und asynchron.
- **Gegner:** Einladungslink für Freunde oder Zufallsgegner nach Elo. Gastzugang ohne E-Mail, Sicherung per Magic Link.
- **Community:** Spieler melden falsche Fragen, Autoren reichen Fragen ein und korrigieren, Reviewer geben frei, Admins verwalten alles.
- **Motivation:** XP, Level, Wochen- und Gesamtrangliste, Autoren-Rangliste, tägliche Serien.
- **Plattformen:** PWA (Web-Push) und Android-APK (Capacitor) mit zwei Varianten:
  `fdroid` (ohne Google-Bibliotheken, Polling/UnifiedPush) und `play` (mit FCM).

## Aufbau

```
packages/core   Reine Spiellogik in TypeScript, ohne I/O: Partie, Elo, Rollen, Meldungen, Fragenauswahl
packages/db     PostgreSQL-Migrationen
packages/server Konten, Gäste, Magic Link/Code-Login, Sitzungen, Rate-Limits (ohne Web-Framework)
```

## Entwicklung

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install
npm test          # Tests laufen gegen PGlite (Postgres im Prozess), kein Docker nötig
npm run typecheck
```

Gegen ein echtes PostgreSQL testen:

```bash
docker compose -f docker-compose.dev.yml up -d
PG_TEST_URL=postgres://openquiz:openquiz@localhost:5432/postgres npx vitest run packages/server
```

Achtung: Der Lauf mit `PG_TEST_URL` leert das Schema `public` der angegebenen Datenbank.
Nimm dafür eine Wegwerf-Datenbank.

## Lizenz

- Code: [AGPL-3.0-or-later](LICENSE)
- Fragen: CC BY-SA 4.0 (kompatibel zur Open Trivia DB)
