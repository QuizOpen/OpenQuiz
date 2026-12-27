# Betrieb einer eigenen Instanz

1. `cp .env.example .env` und ausfüllen: `POSTGRES_PASSWORD`, `PUBLIC_BASE_URL` (öffentliche https-Adresse),
   `AUTH_SECRET` (`openssl rand -hex 32`), SMTP-Zugang (`SMTP_*`) für die Login-E-Mails.
2. `docker compose up -d` baut das Image und startet Datenbank, App (Port 3000, nur lokal erreichbar) und die tägliche Sicherung.
   Die Migrationen laufen beim Start automatisch.
3. Davor einen Reverse-Proxy mit HTTPS setzen (z. B. Caddy: `quiz.example.org { reverse_proxy 127.0.0.1:3000 }`).
   Für den Standardserver siehe unten.
4. Beim ersten Start mit leerer Datenbank lädt die App alle Fragen aus `data/questions` (Deutsch und Englisch,
   sofort freigegeben). Das läuft im Hintergrund und dauert etwa eine Minute; der Fortschritt steht im Log
   (`docker compose logs -f app`). Wird die App dabei gestoppt, setzt sie beim nächsten Start fort. Bestehende
   Datenbanken bleiben unverändert (neue Fragen kommen dort über Migrationen, z. B. `0019_quiz_questions.sql`, oder
   per `import-questions`). Mit `QUESTIONS_DIR=off` in `.env` entfällt die Erstbefüllung; einzelne Dateien
   lassen sich dann von Hand laden (sie sind sofort im Spiel):
   ```bash
   docker compose run --rm --no-deps app sh -c 'cd apps/api && node --import tsx src/cli/import-questions.ts ../../data/questions/de-seed.json'
   ```
   Die Kategorie „Aktuelles“ bekommt ihre Fragen nicht so, sondern wöchentlich von einer Quelle im Netz
   ([aktuelles.md](aktuelles.md)); ohne `NEWS_QUESTIONS_URL` bleibt sie leer und wird nicht angeboten.
5. Dich selbst zum Admin machen (vorher einmal per E-Mail anmelden):
   ```bash
   docker compose run --rm --no-deps app sh -c 'cd apps/api && node --import tsx src/cli/make-admin.ts name@example.org'
   ```

Die Bilder der Bildfragen liegen im Image (`data/images`) und werden unter `/images/` ausgeliefert, ohne Einstellung und
ohne eigene Sicherung; der Reverse-Proxy reicht diesen Pfad wie alle anderen an die App durch.

Wie viele Spieler eine Instanz trägt und was mehr ermöglicht: [performance.md](performance.md).

## Suchmaschinen und Linkvorschau

Titel und Beschreibung stehen in `apps/web/src/app.html`. Die Infoseiten `/spielregeln` und `/en/rules` sind fertiges
HTML in `apps/web/info/` mit den Screenshots aus `docs/screenshots/`, englische in `en/` (`apps/api/src/info.ts`); ändern sich Regeln oder
Funktionen, gehören beide READMEs und beide Seiten zusammen angepasst. Was die öffentliche Adresse braucht (Canonical, Vorschaubild,
`/robots.txt`, `/sitemap.xml`), erzeugt die API beim Ausliefern aus `PUBLIC_BASE_URL` (`apps/api/src/web.ts`).
Aufgenommen werden nur Startseite, Infoseiten, Impressum und Datenschutzerklärung, alle anderen Seiten tragen `X-Robots-Tag: noindex`.
Der Reverse-Proxy muss diese Pfade deshalb an die App durchreichen.

## Impressum und Datenschutzerklärung

Die Seiten `/impressum` und `/datenschutz` (im Footer verlinkt) zeigen Name, Anschrift und E-Mail-Adresse des Betreibers.
Die Angaben stehen nicht im Repository, sondern in der `.env` des Servers (`OPERATOR_NAME`, `OPERATOR_STREET`,
`OPERATOR_CITY`, optional `OPERATOR_COUNTRY`, `OPERATOR_EMAIL`); die API liefert sie über `GET /api/operator` aus. Fehlt eine
Pflichtangabe, zeigen die Seiten nur den Hinweis, dass der Betreiber sie noch nicht hinterlegt hat. Wer eine eigene Instanz
öffentlich betreibt, setzt sie und prüft die Datenschutzerklärung (`apps/web/src/routes/datenschutz/+page.svelte`) gegen den
eigenen Betrieb: Hosting- und E-Mail-Anbieter, Protokolle des Reverse-Proxys, aktivierte Benachrichtigungswege (Web-Push, FCM)
und die zuständige Aufsichtsbehörde (`apps/web/src/lib/legal.ts`). Ändert sich etwas an den gespeicherten Daten (neue Tabelle
mit Personenbezug, neuer Dienst von Dritten), gehört die Erklärung im selben Pull Request angepasst.

## Open-Source-Lizenzen

`/licenses.txt` listet die Open-Source-Komponenten mit Lizenztexten: die Pakete im Bundle der Oberfläche und alle
Produktions-Abhängigkeiten aus `package-lock.json`. Der Web-Build erzeugt die Datei selbst (`scripts/licenses.ts`, Plugin in
`apps/web/vite.config.ts`), sie wird also nirgends von Hand gepflegt und ist im Impressum verlinkt. Im Entwicklungsmodus (`vite dev`) fehlen
die Pakete des Bundles, weil es keins gibt. Die Android-Bibliotheken stehen in `android-licenses.txt` der App
([android.md](android.md)).

## Standardserver

Die öffentliche Instanz des Projekts ist `https://www.openquiz.de`. Die Android-App verbindet sich ohne eigene
Einstellung dorthin (`DEFAULT_APP_SERVER` in `apps/web/src/lib/api.ts`, siehe [android.md](android.md)).

- In ihrer `.env` steht `PUBLIC_BASE_URL=https://www.openquiz.de`. Daraus entstehen die Links in den Login-E-Mails
  und der erlaubte Ursprung für Anfragen aus dem Browser.
- Die Adresse ohne `www` leitet der Reverse-Proxy weiter. Sonst lehnt die API Anfragen von `https://openquiz.de` als
  fremde Seite ab. Mit Caddy:
  ```
  www.openquiz.de { reverse_proxy 127.0.0.1:3000 }
  openquiz.de { redir https://www.openquiz.de{uri} permanent }
  ```
- `ANDROID_CERT_SHA256` enthält die Fingerabdrücke der App-Signatur. Erst damit öffnen der Anmeldelink aus der E-Mail und
  Einladungslinks die App ([android.md](android.md), „App Links“).
- Ändert sich die Domain, müssen `PUBLIC_BASE_URL`, `DEFAULT_APP_SERVER`, der Platzhalter `appLinkHost` im Manifest
  (`apps/android/android/app/build.gradle`) und diese Dokumentation zusammen angepasst werden; bereits installierte Apps behalten die alte Adresse, bis sie aktualisiert sind.

## Updates (Image aus der CI)

Bei jedem Release (von Hand angestoßen, siehe [release.md](release.md)) baut die CI das Image und legt es in der GitHub Container Registry ab:
`ghcr.io/<owner>/<repo>:latest`, zusätzlich `:<version>` (z. B. `:0.3.1`, siehe [release.md](release.md)) und `:sha-<commit>` für den Commit des Releases. Live geht es erst, wenn du auf dem
Server das Deploy-Skript startest.

Einmalig einrichten:

1. Standard ist das Image dieses Projekts, `ghcr.io/quizopen/openquiz`. Für einen eigenen Fork in `.env`
   `OPENQUIZ_IMAGE=ghcr.io/<owner>/<repo>` setzen (alles in Kleinbuchstaben).
2. Ist das Repository privat, auf dem Server bei der Registry anmelden. Dafür ein Personal Access Token
   (classic) nur mit dem Recht `read:packages` anlegen:
   ```bash
   docker login ghcr.io -u <github-name>
   ```
   Bei einem öffentlichen Repository kannst du das Paket unter „Packages“ → „Package settings“ öffentlich schalten
   und brauchst keine Anmeldung.
3. Ab jetzt die App mit `scripts/deploy.sh` starten: Es sichert vorher die Datenbank und prüft danach den Start.

Neue Version einspielen (im Verzeichnis mit der `docker-compose.yml`):

```bash
scripts/deploy.sh
```

Das Skript sichert zuerst die Datenbank nach `./backups`, holt das Image, startet die App neu (die Migrationen laufen
dabei automatisch) und prüft `/api/health`. Schlägt die Prüfung fehl, zeigt es die Logs und den Befehl zum
Zurückrollen. Eine bestimmte Version spielst du so ein:

```bash
scripts/deploy.sh 0.3.1
```

Ein späteres `scripts/deploy.sh` ohne Angabe geht wieder auf `latest`. Ändern sich `docker-compose.yml` oder die
Skripte selbst, vorher im Server-Verzeichnis `git pull` ausführen.

Das Postgres-Image ist in der `docker-compose.yml` auf einen Digest festgelegt. Patches für Postgres kommen deshalb erst
mit `git pull`, danach `docker compose up -d`.

Ohne Registry geht es weiterhin direkt auf dem Server: `git pull && docker compose up -d --build`.

## PostgreSQL 19

Seit Dezember 2026 läuft die Datenbank mit PostgreSQL 19 statt 16. Neue Instanzen brauchen dafür nichts zu tun.
Eine bestehende Instanz muss ihre Daten einmal umziehen: Ein neues Major-Release liest die Dateien des alten nicht,
und ab Version 18 liegen sie im Container an einem anderen Ort. Deshalb nutzt die `docker-compose.yml` jetzt das
Volume `postgres-data` statt `pgdata`.

Im Server-Verzeichnis, **bevor** `scripts/deploy.sh` oder `docker compose up` läuft:

```bash
git pull
```

```bash
scripts/postgres-upgrade.sh
```

Das Script stoppt alle Dienste (die App ist dabei kurz nicht erreichbar), sichert jede Datenbank aus dem alten Volume
nach `postgres-upgrade-<Zeit>/`, spielt sie in PostgreSQL 19 ein, vergleicht die Zeilenzahl jeder Tabelle
und startet alles wieder. `scripts/deploy.sh` bricht ab, solange der Umzug fehlt; ein bloßes `docker compose up -d`
dagegen würde PostgreSQL 19 mit leerer Datenbank starten (die Daten im alten Volume bleiben dabei erhalten).

Ob der Umzug gelaufen ist, merkt sich das Script in der Datei `.postgres-upgraded`. Wer schon früher umgezogen ist und
das alte Volume noch hat, legt sie einmal von Hand an (`touch .postgres-upgraded`) oder löscht das alte Volume.

Das alte Volume bleibt zum Zurückrollen erhalten. Zurück auf 16: den vorherigen Stand der `docker-compose.yml`
auschecken und `docker compose up -d`; was seit dem Umzug geschrieben wurde, fehlt dann. Läuft alles, gibt
`docker volume rm <projekt>_pgdata` den Platz frei (der Name steht in der letzten Ausgabe des Scripts).

## Benachrichtigungen (optional)

- **Web-Push:** `docker compose run --rm --no-deps app npm run vapid -w @openquiz/api` und die Ausgabe in `.env` eintragen.
- **FCM** (nur Play-Variante der App): Dienstkonto-JSON in einer Zeile als `FCM_SERVICE_ACCOUNT`.
- **UnifiedPush/ntfy im eigenen Netz:** `PUSH_ALLOW_PRIVATE_ENDPOINTS=true`.
- Die F-Droid-App braucht nichts davon, sie fragt `GET /api/notifications` ab.

## Langsame Anfragen

Hängt das Spiel einmal (der Klick auf eine Antwort braucht Sekunden), steht im Log, woran es lag. `docker compose logs app`
und `docker compose logs postgres` zeigen die Zeitpunkte; gesucht wird um die Uhrzeit des Hängers.

| Meldung | Bedeutung |
| --- | --- |
| `Anfrage langsam: POST /api/games/:id/answer 200 nach 10234 ms` | Die Anfrage dauerte ab 2 s. Das Muster nennt die Route, nie IDs oder Codes. |
| `Datenbank langsam: wartete auf eine Verbindung …` | Alle Verbindungen des Pools waren belegt (`DATABASE_POOL_SIZE`, Standard 20). Die Klammer zeigt offen, frei und wartend. |
| `Datenbank langsam: Transaktion dauerte …` oder `Abfrage dauerte …: SELECT …` | Die Datenbank war langsam oder eine Sperre hielt auf; die Abfrage steht im Postgres-Log. |
| `Prozess langsam: Ereignisschleife stand bis zu … ms still` | Der Node-Prozess selbst hing (Rechnen, Speicherbereinigung, überlasteter Server); die Datenbank merkt davon nichts. |
| Postgres: `process … still waiting for ShareLock …` mit `Process holding the lock` | Eine Abfrage wartete auf eine Sperre; das Log nennt auch die haltende Abfrage. |
| Postgres: `duration: … ms  statement: …` | Eine Abfrage lief länger als 1 s. |

Fehlt jede dieser Meldungen, obwohl der Spieler Sekunden gewartet hat, lag es vor der API: Netz, Reverse-Proxy oder Gerät.
Beim ersten Start nach dieser Änderung startet Postgres einmal neu, weil sich sein Start-Kommando geändert hat.

## Sicherung

Der Dienst `backup` schreibt täglich einen Dump nach `./backups` und behält 14 Tage. Wiederherstellen: Der Dump
gehört in eine leere Datenbank, die bisherige wird also **gelöscht**. Erst prüfen, dass die Datei vollständig ist:

```bash
gunzip -t backups/openquiz-DATUM.sql.gz
```

Dann die App anhalten, die Datenbank neu anlegen und einspielen; bei einem Fehler bleibt sie leer:

```bash
docker compose stop app
docker compose exec -T postgres dropdb -U openquiz --force openquiz
docker compose exec -T postgres createdb -U openquiz openquiz
gunzip -c backups/openquiz-DATUM.sql.gz | docker compose exec -T postgres psql -q -v ON_ERROR_STOP=1 --single-transaction -U openquiz openquiz
docker compose start app
```

Kopiere `./backups` zusätzlich an einen anderen Ort; ein Dump auf demselben Rechner schützt nicht vor dessen Ausfall.
