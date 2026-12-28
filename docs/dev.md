# Entwicklung

Wie die lokale Umgebung läuft und wie man an Daten, Logs und Logins kommt. Bauen und Testen in Kurzform steht im README.

## Umgebung starten

```bash
cp .env.example .env      # einmalig, AUTH_SECRET setzen
scripts/dev.sh start      # Postgres + Mailpit (Docker), API und Web im Hintergrund
scripts/dev.sh status     # was läuft, antworten die Dienste
scripts/dev.sh logs       # Ausgabe von API und Web verfolgen
scripts/dev.sh stop
```

| Dienst | Adresse | Neu laden |
| --- | --- | --- |
| Weboberfläche (Vite) | http://localhost:5173 | Hot Reload |
| API (Hono, `tsx watch`) | http://localhost:3000/api/health | startet bei Änderungen in `apps/api`, `packages/server`, `packages/core` neu |
| Mailpit (Login-Mails) | http://localhost:8025 | – |
| PostgreSQL | `localhost:5432`, Benutzer/Passwort/DB `openquiz` | – |

Logs und Prozess-IDs liegen in `.logs/` (`api.log`, `web.log`). Die API liest die `.env` im Projektordner; Migrationen laufen beim Start.

Neue Spalten oder Antwortfelder kommen erst an, wenn die API neu gestartet hat. Läuft sie nicht über `scripts/dev.sh` oder `npm run dev:api`, liefert sie den alten Stand, und die Oberfläche bricht an fehlenden Feldern ab.

## Parallel arbeiten

Jede Aufgabe mit Änderungen bekommt einen eigenen Branch in einem eigenen Worktree unter `.claude/worktrees/`. So arbeiten mehrere Claude-Sessions (oder du und eine Session) gleichzeitig, ohne sich Dateien, Branch, Index, Ports oder Datenbank wegzunehmen. Der Hauptordner bleibt für alle Sessions unverändert.

```bash
scripts/feature.sh feature/fragetyp-schaetzen   # Branch von origin/main, Worktree, .env, npm ci
```

Präfixe für Branches, die `scripts/feature.sh` anlegt: `feature/`, `fix/`, `refactor/`, `docs/`, `chore/`. In Claude Code wechselt die Session danach mit EnterWorktree (Pfad aus der Ausgabe) in den Worktree. Startest du eine Session in der App direkt mit Worktree, legt Claude Code ihn selbst an (Branch `claude/…`) und kopiert die Dateien aus `.worktreeinclude`; `npm ci` läuft dann noch nicht. Den Branch `claude/…` behält die Session bei, er wird nicht umbenannt.

Hooks in `.claude/settings.json` (`.claude/hooks/parallel-sessions.mjs`) halten das durch:

- Beim Start erfährt jede Session, ob sie im Hauptordner oder in einem Worktree steht, welche anderen Worktrees es gibt und welche Branches sie haben.
- Im Hauptordner blockt der Hook Änderungen an versionierten Dateien und Git-Befehle, die Branch, Index, Stash oder Arbeitsdateien ändern (`checkout`, `switch`, `commit`, `add`, `stash`, `reset` …). Lesen, `git fetch` und `git worktree` gehen.
- In keinem Checkout wird auf `main` committet oder nach `main` gepusht; Änderungen kommen per Pull Request.

Die Hooks gelten nur für Claude. Im Terminal arbeitest du im Hauptordner wie gewohnt; er bleibt auf `main`. Die Tests des Hooks liegen in `.claude/hooks/test/` und laufen mit `npm test`.

`scripts/dev.sh start` richtet einen Worktree beim ersten Start ein: freie Ports ab 3001 (API) und 5174 (Web) und eine eigene Datenbank `openquiz_<ordner>` im gemeinsamen Postgres, eingetragen in die `.env` des Worktrees. Postgres und Mailpit laufen für alle Checkouts nur einmal. Die eigenen Adressen zeigt `scripts/dev.sh status`; `npm run e2e` und `dev-session` nehmen sie aus der `.env`.

Fertig (Pull Request gemergt):

```bash
scripts/feature-remove.sh <name>   # Dev-Server beenden, Datenbank openquiz_<ordner> löschen, Worktree entfernen
```

Das Script bricht ab, solange der Worktree nicht committete oder neue Dateien hat. Den Branch löscht es nur, wenn `gh` den Pull Request als gemergt meldet.

## Datenbank

Tabellen und Beziehungen als ER-Diagramm: [datenbank.md](datenbank.md).

`psql` gibt es nur im Container:

```bash
docker exec -it openquiz-postgres-1 psql -U openquiz -d openquiz
```

### Umstieg von PostgreSQL 16 auf 19

Das Dev-Postgres liegt seit PostgreSQL 19 im Volume `openquiz_postgres-data` statt `openquiz_pgdata`. Solange das alte Volume da ist und das neue fehlt, bricht `scripts/dev.sh start` ab. Weil sich alle Checkouts einen Container teilen, erst alle Worktrees auf einen Stand mit PostgreSQL 19 bringen (ein Checkout auf altem Stand würde beim Start wieder Postgres 16 hochfahren), dann einmal:

```bash
scripts/postgres-upgrade.sh --dev   # übernimmt die Datenbanken aller Worktrees; Dumps in postgres-upgrade-<Zeit>/
```

Wer die alten Dev-Daten nicht braucht, löscht stattdessen das alte Volume: `docker volume rm openquiz_pgdata`.

Admin-Rechte für ein registriertes Konto: `npm run make-admin -w @openquiz/api -- name@example.org` (mit `DATABASE_URL` aus der `.env`).

## Angemeldet testen

`dev-session` gibt ein Sitzungs-Token aus, ohne Login per E-Mail. Fehlt das Konto, legt es der Befehl an; `--admin` macht es zum Admin. Er läuft nur gegen eine lokale Datenbank.

```bash
TOKEN=$(npm run -s dev-session -w @openquiz/api -- e2e-admin@openquiz.test --admin)
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/review/queue
```

Im Browser (oder in Playwright) ist dasselbe Token das Cookie `oq_session` für `localhost`.

## Prüfen

| Befehl | Was | Wann |
| --- | --- | --- |
| `npm run check` | Typprüfung, `svelte-check`, Tests (PGlite, höchstens 8 Testprozesse mit je rund 1 GB; anders über `VITEST_MAX_WORKERS`) | Pre-Commit-Hook und CI |
| `npm run test:pg` | Server-Tests gegen echtes Postgres in einer Wegwerf-Datenbank | CI, bei SQL-Änderungen |
| `npm run lint:sh` | Shellcheck über alle Shell-Scripte, feste Version per Docker | CI; nach Änderungen an Scripten |
| `npm run e2e` | Jede Seite als Gast und Admin im Browser, ohne JS-Fehler und 5xx | CI (Job `e2e`, startet die Umgebung mit `scripts/dev.sh`); lokal nach Änderungen an der Oberfläche, braucht die laufende Umgebung und Docker |
| `npm audit --audit-level=high` | Bekannte Schwachstellen in allen Abhängigkeiten, auch Werkzeugen | Workflow `Abhängigkeiten` bei jedem PR, auf `main` und täglich; nach Änderungen am Lockfile |

`npm run e2e -- --grep review` führt nur passende Tests aus. Screenshots fehlgeschlagener Tests landen in `e2e/results/`.

## Abhängigkeiten

Renovate (GitHub-App, Konfiguration in [`renovate.json`](../renovate.json)) öffnet PRs für npm-Pakete, GitHub Actions, Docker-Images und Node.js. Eine neue Version muss mindestens 48 Stunden veröffentlicht sein, bevor ein PR kommt; Sicherheitsupdates kommen sofort. Die Übersicht steht im Issue „Dependency Dashboard“.

Actions sind auf den Commit-SHA gepinnt (die Version steht als Kommentar dahinter), fremde Docker-Images auf `Tag@sha256:…`. Neue Verweise genauso eintragen, `scripts/test/pinning.test.ts` prüft das. Renovate hält die Hashes aktuell, auch in den Scripten unter `scripts/`; ein neu gebautes Image unter demselben Tag kommt deshalb als eigener PR. Nicht gepinnt ist das eigene Image `ghcr.io/…/openquiz` (Version über `OPENQUIZ_TAG`). Die Images in `branding/` hebt man von Hand.

Ob das Lockfile alle verlangten Pakete enthält, prüft `scripts/test/lockfile.test.ts`; schlägt er an, das Lockfile von `main` holen und `npm update <paket>` ausführen.

- Gruppiert: Capacitor-Pakete; Playwright als npm-Paket und Image; Node.js in `.nvmrc`, `Dockerfile`, CI und `@types/node`; das JDK in `apps/android/build.Dockerfile` und CI.
- Kein PR für einen Postgres-Major: der braucht Dump und Restore, das geht nur von Hand.
- `apps/android/android/` ist ausgenommen, die Gradle-Dateien folgen der Capacitor-Version.
- Nichts wird automatisch gemergt.

Die Konfiguration lokal prüfen: `npx --package renovate renovate-config-validator`.

### Schwachstellen in Abhängigkeiten

Neue Meldungen erscheinen, ohne dass sich am Code etwas ändert. Wird der Workflow `Abhängigkeiten` in einem PR rot, der keine Abhängigkeiten anfasst, kommt die Lücke von außen: Sie wird in einem eigenen Branch (`chore/…`) behoben, nicht im PR nebenbei. Der tägliche Lauf auf `main` zeigt dasselbe ohne PR an.

Reicht `npm audit fix` nicht, weil ein Paket eine alte Version verlangt, erzwingt `overrides` in der Wurzel-`package.json` die behobene Version. Danach `npm update <paket>`; `npm install` allein lässt die alte Version im Lockfile stehen. Bestehende Overrides:

- `plist` ^6.0.0: Die Capacitor-CLI (auch 9.x) sowie `native-run` und `simple-plist` verlangen plist 3, die Lücke ist erst ab 5.0.1 behoben. plist ab 5 ist reines ESM; die `require()`-Aufrufe der drei Pakete brauchen deshalb Node ≥ 20.19, so viel verlangt schon Vite für das Web-Bundle. plist liest außerdem `<data>` als `Uint8Array` statt `Buffer`. Daran scheitert bei `native-run` höchstens das Koppeln mit iOS-Geräten, eine iOS-App gibt es nicht; vor einer müsste man das prüfen. Entfällt, sobald die drei Pakete plist ≥ 5.0.1 verlangen.
- `tar` ^8.1.5: Die Capacitor-CLI (auch 9.x) verlangt tar 7, dessen Lücken erst in 8.1 behoben sind. Sie ruft nur `extract({ file, cwd })` für ihre mitgelieferten Vorlagen auf, und das ergibt mit tar 8 dieselben Dateien wie mit tar 7, mit denselben Rechten. tar 8 verlangt laut `engines` Node ≥ 22. Mit Node 18 und 20 entpackt es die Vorlagen trotzdem gleich, wichtig etwa für den F-Droid-Build mit dem Node aus Debian. Entfällt, sobald die Capacitor-CLI tar ≥ 8.1.5 verlangt.

## Weboberfläche und API

Die Oberfläche ruft die API nur über `api()` aus `apps/web/src/lib/api.ts` auf, mit Route und Parametern:

```ts
const game = await api('GET', '/games/:id', { params: { id } });
await api('POST', '/games/:id/answer', { params: { id }, body: { choice } });
```

Routen und Antworttypen kommen aus `AppType` in `apps/api/src/app.ts`. Die Routen dort sind deshalb eine einzige Kette (`app.get(…).post(…)`); eine neue Route wird an die Kette gehängt, sonst kennt die Oberfläche sie nicht. `svelte-check` meldet jede Stelle, die nicht mehr zur Antwort des Servers passt.

## Android

`scripts/android-build.sh` baut die APKs ohne lokales JDK oder Android SDK, Details in [android.md](android.md).
