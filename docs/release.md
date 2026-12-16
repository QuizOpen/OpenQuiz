# Versionen und Releases

Die Version der App steht in keiner Datei. Sie ist der Git-Tag `v<major>.<minor>.<patch>` ([SemVer](https://semver.org/lang/de/)),
und die CI setzt ihn, wenn ein Release angestoßen wird. So gibt es keine Versionsänderung, die in Pull Requests kollidiert,
und keinen Bot-Commit auf `main`.

## Release anstoßen

Ein Merge auf `main` wird nur getestet und veröffentlicht nichts. Ein Release entsteht, wenn jemand die CI von Hand
auf `main` startet: in GitHub unter Actions → CI → „Run workflow“, oder

```bash
gh workflow run ci.yml --ref main
```

Claude-Sessions stoßen ein Release nur an, wenn der Nutzer darum bittet. Vorher nennen sie die Pull Requests seit dem
letzten Tag und die Version, die herauskommt; danach prüfen sie, ob der Lauf grün ist (`gh run watch`).

## Ablauf eines Releases

1. Alle Tests sind grün (Job `test`).
2. Job `release` bestimmt die nächste Version (`scripts/version.ts next`), setzt den Tag und legt ein GitHub-Release
   mit automatisch erzeugten Notizen an (Gliederung nach Labels: `.github/release.yml`).
3. Job `docker` baut das Image mit dieser Version und veröffentlicht es als `ghcr.io/<owner>/<repo>:latest`, `:<version>`
   (ohne `v`) und `:sha-<commit>`. Das Image trägt die Version im Label `org.opencontainers.image.version`;
   `scripts/deploy.sh` nennt sie am Ende.

Der erste Tag ist `v1.1.0`; danach zählt jedes Release einmal hoch, egal wie viele Pull Requests es enthält.

## Welche Stufe? Labels am Pull Request

| Label am Pull Request | Stufe | Beispiel |
| --- | --- | --- |
| `breaking` | Hauptversion | 1.4.2 → 2.0.0: Datenbank oder API verlangt vom Betreiber einen Eingriff |
| `enhancement` | Nebenversion | 1.4.2 → 1.5.0: neue Funktion |
| alles andere (`bug`, `documentation`, `abhängigkeiten`, kein Label) | Patch | 1.4.2 → 1.4.3 |

Der Pull Request bekommt das Label vor dem Merge; bei Claude-Sessions setzt es die Session beim Öffnen des Pull Requests
(`gh pr edit --add-label enhancement`). Das Label `breaking` gibt es noch nicht im Repository:

```bash
gh label create breaking --color B60205 --description "Inkompatible Änderung (hebt die Hauptversion)"
```

Ein Release enthält in der Regel mehrere Pull Requests; es gilt die höchste Stufe aller seit dem letzten Tag. Von Hand erzwingen: `BUMP=minor node scripts/version.ts next` zeigt, was herauskäme; in der CI setzt man `BUMP` im Job `release`.

## Wo die Version erscheint

- **Footer der Oberfläche** („OpenQuiz 1.5.0"): beim Bauen eingesetzt (`__APP_VERSION__` in `apps/web/vite.config.ts`).
  Auf einem Release steht nur die Version; ein lokaler Stand zeigt den Abstand zum letzten Tag und den Commit
  (`1.5.0+4.gabc1234`, mit `.dirty` bei ungesicherten Änderungen). Ohne Git (Docker) kommt sie aus `APP_VERSION`.
- **Android:** `versionName` ist die Version, `versionCode = major * 10000 + minor * 100 + patch` (1.5.0 → 10500),
  damit Updates immer höher zählen. `scripts/android-build.sh` übergibt `APP_VERSION` selbst; mit eigener Toolchain
  `APP_VERSION=$(node scripts/version.ts) ./gradlew …`. Minor und Patch dürfen nicht über 99 steigen, sonst bricht die Reihenfolge.
- **F-Droid:** `fdroid/de.openquiz.app.yml` ist die Vorlage mit Platzhaltern (`@VERSION@`, `@VERSION_CODE@`, `@COMMIT@`). Die
  Stufe 4 von `scripts/store-setup.sh` setzt pro Release Version, `versionCode` und den vollen Commit-Hash ein (F-Droid verlangt
  den Hash, keinen Tag). Das bleibt Handarbeit, weil die Version nicht in einer Datei im Repository steht. Die Fastlane-Texte und
  der Changelog (`fastlane/metadata/android/<Sprache>/changelogs/<versionCode>.txt`) müssen im Release-Stand liegen, den F-Droid baut.

## Lokal

```bash
node scripts/version.ts        # Version dieses Checkouts
```

Tags holt `git fetch --tags`; ohne sie zeigt ein Checkout `0.0.0+g<commit>`.
