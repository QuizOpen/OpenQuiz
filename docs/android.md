# Android-App

Die App ist die gleiche Oberfläche wie die Web-App (Capacitor-Hülle), gebaut mit `VITE_TARGET=app`.
Der Server ist in der App einstellbar. Standardserver ist `https://www.openquiz.de` (`DEFAULT_APP_SERVER` in
`apps/web/src/lib/api.ts`); eine andere Instanz gibst du beim Bauen als `VITE_API_BASE` an.

## Varianten

| Variante | applicationId | Benachrichtigungen | Google-Bibliotheken |
| --- | --- | --- | --- |
| `fdroid` | `de.openquiz.app` | Abruf im Hintergrund (WorkManager, frühestens alle 15 Minuten) über `GET /api/notifications`; optional sofort über den Vordergrunddienst (siehe unten) | keine |
| `play` | `de.openquiz.app.play` | Firebase Cloud Messaging (nur Art, Partie und Spitzname des Gegners) | ja (`firebase-messaging`) |

Die applicationId folgt der Domain des Standardservers in umgekehrter Schreibweise (`openquiz.de` → `de.openquiz`).
Nach der ersten Veröffentlichung bleibt sie fest: Mit einer neuen ID gilt die App für Android, Play und F-Droid als
eine andere App, bestehende Installationen bekommen keine Updates mehr.

### Sofort-Benachrichtigung (nur `fdroid`, optional)

Der WorkManager darf höchstens alle 15 Minuten abfragen, im Standby (Doze) oft viel seltener. Wer schneller benachrichtigt
werden will, schaltet im Nutzermenü „Sofort benachrichtigen“ ein (Standard: aus). Dann läuft `ListenService`, ein
Vordergrunddienst (Typ `specialUse`, dauerhafte Meldung in der Leiste, Kanal „Verbindung zum Server“ mit der niedrigsten
Wichtigkeit). Er fragt `GET /api/notifications?after=<id>&wait=25` ab; der Server hält die Anfrage bis zu 25 Sekunden offen
(Long-Polling, höchstens 30) und antwortet, sobald etwas im Postfach liegt (Prüfung alle 2 Sekunden). Bei Fehlern wartet der
Dienst mit Backoff (bis 2 Minuten). Die Abfrage des WorkManagers läuft als Rückfall weiter; `Inbox` sorgt dafür, dass ein
Eintrag nicht doppelt angezeigt wird.

- Der Schalter steht in den SharedPreferences (`live`) und gehört zum Gerät: Abmelden stoppt den Dienst, der nächste Login
  startet ihn wieder. `BootReceiver` startet ihn nach dem Hochfahren und nach einem App-Update.
- Beim Einschalten bittet die App um die Ausnahme von der Akku-Optimierung (`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`); ohne sie
  sperrt Android im Standby das Netz, und die Meldungen kommen verspätet.
- Dienst, Berechtigungen und Receiver stehen nur in `app/src/fdroid/AndroidManifest.xml`. Die Play-Variante ändert sich nicht.
- Ein Reverse-Proxy muss Anfragen mindestens 30 Sekunden offen halten (Caddy tut das standardmäßig).

UnifiedPush ist serverseitig vorbereitet (`channel: "unifiedpush"`), die App nutzt es noch nicht.

Die Texte der Benachrichtigungen stehen in `res/values/notifications.xml` (englisch) und `res/values-de/`; die Sprache
folgt dem Gerät, nicht der Sprachwahl in der App. Der Server schickt nur die Art und den Namen des Gegners
(bzw. des Einladenden): im Postfach als `name`, in der FCM-Nachricht als `n` (Google kann ihn lesen). Ohne Namen erscheint
der allgemeine Text. Damit eine installierte App
keine leere Meldung zeigt, bekommt sie nur Arten, die sie kennt: Bei einer neuen Art steigt `NOTIFICATION_VERSION` in `Inbox.java`
und in `apps/web/src/lib/native.ts`, und der Server trägt die Art in `SINCE_VERSION` (`packages/server/src/push/types.ts`) ein.

Ein Tipp auf eine Clubeinladung öffnet die Startseite (`openquiz://invitations`).
Ein Tipp auf eine Benachrichtigung zu einer Partie öffnet die Partie: `NotificationHelper` gibt dem Intent `openquiz://game/<id>` mit,
`NotifyPlugin` meldet ihn wie einen App Link an die Oberfläche (`app-link.ts` lässt nur eine Partie-ID zu). Dafür steht kein
Filter im Manifest, der Intent geht direkt an `MainActivity`.

### Meldungen beim Öffnen der App

Kommt die App in den Vordergrund, entfernt `MainActivity` alle Partie-Meldungen aus der Leiste (Kanal `games`; die Dauermeldung
des Vordergrunddienstes bleibt). Die `fdroid`-Variante merkt sich dabei außerdem den Stand des Postfachs (`Inbox.markSeen`),
sonst zeigte der nächste Abruf noch Meldungen zu dem, was man gerade in der App gesehen hat. Meldungen des Browsers kann die
App nicht entfernen.

## Bauen

Ohne lokales JDK und Android SDK, nur mit Node 24 und Docker:

```bash
scripts/android-build.sh                         # Debug-APKs beider Varianten
scripts/android-build.sh assembleFdroidRelease   # beliebige Gradle-Tasks, OQ_KEYSTORE* werden durchgereicht
```

Das Skript baut das Image `oq-androidbox:<hash>` aus `apps/android/build.Dockerfile` (JDK 25, SDK 37), aber nur,
wenn es zu diesem Dockerfile noch keins gibt (der Tag ist der Hash der Datei). Den Gradle-Cache hält es in
`~/.cache/openquiz-gradle`. Der erste Lauf lädt SDK und Gradle (über 1 GB), danach dauert ein Build unter einer Minute. Der Container nutzt das Host-Netz, weil Downloads aus dem
Docker-Standardnetz unter WSL hängen bleiben können. Die APKs liegen danach unter
`apps/android/android/app/build/outputs/apk/<variante>/<typ>/`.

Mit eigener Toolchain: JDK 25 (21 geht auch), Android SDK (API 37), Node 24.

Die App läuft ab Android 8.0 (`minSdkVersion` 26, Vorgabe von Capacitor 9). Die Gradle-Dateien unter
`apps/android/android/` hebt Renovate nicht; sie folgen den Migrationsanleitungen von Capacitor
(capacitorjs.com/docs/updating), zusammen mit dem Update der Capacitor-Pakete.

```bash
npm install
npm run sync -w @openquiz/android   # anderer Standardserver: VITE_API_BASE=https://… davor
cd apps/android/android
./gradlew assembleFdroidDebug      # Debug-APK ohne Signatur
./gradlew assembleFdroidRelease    # signiert, wenn OQ_KEYSTORE gesetzt ist
```

Play-Variante mit FCM: `google-services.json` (Paketname `de.openquiz.app.play`) nach
`apps/android/android/app/src/play/` legen (wird nie committet) und mit `-PwithFirebase=true` bauen:

```bash
./gradlew bundlePlayRelease -PwithFirebase=true
```

Auf dem Server dazu `FCM_SERVICE_ACCOUNT` setzen (siehe `.env.example`).

### Prüfsummen der Downloads

In diesem Container läuft Gradle auch mit Release-Schlüssel und Passwörtern. Die beiden Werkzeug-Downloads sowie alle
Bibliotheken und Gradle-Plugins sind deshalb auf einen SHA-256 festgelegt; passt er nicht, bricht der Build ab. Renovate hebt
keine dieser Summen, du änderst sie bei einer neuen Version von Hand mit.

- **Gradle:** `distributionSha256Sum` in `apps/android/android/gradle/wrapper/gradle-wrapper.properties`, passend zu
  `distributionUrl` (die `-all`-Distribution). Den Wert nennen https://gradle.org/release-checksums/ und die Datei
  `<distributionUrl>.sha256`. Version und Summe zusammen setzt in `apps/android/android`:

  ```bash
  ./gradlew wrapper --gradle-version <Version> --distribution-type all --gradle-distribution-sha256-sum <SHA-256>
  ```

  Der Wrapper prüft nur beim Herunterladen. Eine schon entpackte Distribution in `~/.cache/openquiz-gradle/wrapper/` prüft er
  nicht erneut; wer sie neu geprüft haben will, löscht diesen Ordner.
- **Android Command-line Tools:** die Zeile mit `sha256sum -c` in `apps/android/build.Dockerfile`. Google nennt in
  `https://dl.google.com/android/repository/repository2-3.xml` nur SHA-1 und Größe: die neue Datei laden, beides
  vergleichen, dann mit `sha256sum` die neue Summe bilden.
- **Bibliotheken und Gradle-Plugins:** `apps/android/android/gradle/verification-metadata.xml`
  ([Gradle Dependency Verification](https://docs.gradle.org/current/userguide/dependency_verification.html)), siehe unten.

SDK-Plattform und Build-Tools lädt der `sdkmanager` selbst; sie sind hier nicht auf Prüfsummen festgelegt.

#### `verification-metadata.xml` neu erzeugen

Nötig nach jeder Änderung an Abhängigkeiten oder Plugins (Android Gradle Plugin, Firebase, WorkManager, Gradle selbst) und
nach einem Update der Capacitor-Pakete, falls es deren Gradle-Abhängigkeiten ändert: Dann bricht auch der CI-Job `android`
mit „Dependency verification failed“ ab. Im Repo-Ordner, nach `npm ci`:

```bash
rm apps/android/android/gradle/verification-metadata.xml
XDG_CACHE_HOME="$HOME/.cache/openquiz-verification" scripts/android-build.sh --write-verification-metadata sha256 --rerun-tasks \
  assembleFdroidDebug assemblePlayDebug assembleFdroidRelease assemblePlayRelease bundlePlayRelease -PwithFirebase=true
rm -rf "$HOME/.cache/openquiz-verification"
```

- Der leere Cache und `--rerun-tasks` sind nötig. Ohne sie fehlen Einträge für Werkzeuge, die Gradle nur bei wirklich
  ausgeführten Tasks lädt, und ein frischer Checkout (etwa beim Play-Release) scheitert.
- Die Datei hält fest, was in diesem Moment geladen wird. Deshalb den Diff ansehen: Bei unveränderter Version darf sich keine
  Prüfsumme ändern.
- Erfasst sind nur die genannten Tasks und `aapt2` nur für Linux. Andere Tasks (etwa Tests), der Sync in Android Studio oder
  ein Build mit eigener Toolchain unter macOS oder Windows können an fehlenden Einträgen scheitern.

## Einladungen teilen

Die WebView kennt `navigator.share` nicht. „Teilen“ (`InviteShare.svelte`: Partie-, Freundes- und Clubeinladung) öffnet deshalb
über `SharePlugin` den Teilen-Dialog von Android. Einladungstext und Link gehen als ein Text an den Messenger; die Texte stehen
als `game.shareText` und `club.shareText` in `apps/web/src/lib/i18n.svelte.ts`.

## App Links (Anmelde-, Einladungs- und Clublink)

Die Links `https://<Domain>/login/verify?token=…` (Anmeldung per E-Mail), `https://<Domain>/join/<Code>` (Herausforderung)
und `https://<Domain>/club/join/<Code>` (Clubbeitritt) öffnen die App statt des Browsers. Dafür gehören drei Dinge zusammen:

- Das Manifest hat einen Filter mit `autoVerify` für genau diese Pfade. Die Domain ist der Platzhalter `appLinkHost`
  (Standard `www.openquiz.de`; andere Instanz: `-PAPP_LINK_HOST=<Domain>`, z. B. `scripts/android-build.sh assembleFdroidDebug -PAPP_LINK_HOST=…`).
- Der Server liefert `/.well-known/assetlinks.json` für `de.openquiz.app` und `de.openquiz.app.play` aus. Die Fingerabdrücke
  der Signaturzertifikate stehen in `ANDROID_CERT_SHA256` in der `.env` (durch Komma getrennt, siehe `.env.example`).
- `NotifyPlugin` meldet der Oberfläche den Link (`linkOpened`), `+layout.svelte` springt zur passenden Seite. Eingelöst
  wird dort erst nach einem Tipp („Bestätigen“ bzw. „Annehmen“), wie im Browser.

Android prüft die Datei bei der Installation. Der Fingerabdruck muss also zu dem Schlüssel passen, mit dem die APK signiert
ist.

Aus Play installierte Apps signiert Google selbst (Play App Signing), nicht mit dem Upload-Schlüssel. Google kann mehrere
App-Signaturschlüssel führen (klassisch, Post-Quanten, bisherige). In `ANDROID_CERT_SHA256` gehören die SHA-256-Fingerabdrücke
**aller** dieser Schlüssel; fehlt einer, öffnet sich auf manchen Geräten weiter der Browser. Die Play Console zeigt sie bei der
App unter „Protected with Play“ → Play Store-Schutz → Play App-Signatur verwalten (ältere Console: Testen und veröffentlichen
→ App-Integrität). Nach einer Änderung am Server die App neu installieren. Ob der Link verifiziert ist, steht auf dem Gerät
unter Einstellungen → Apps → OpenQuiz → „Standardmäßig öffnen“.

Die Release-Schlüssel zeigt `keytool -list -v -keystore openquiz-release.jks`. `scripts/android-build.sh` signiert
Debug-Builds mit einem Schlüssel, der unter `~/.cache/openquiz-gradle/android/debug.keystore` bleibt:

```bash
keytool -list -v -keystore ~/.cache/openquiz-gradle/android/debug.keystore -storepass android | grep SHA256
```

Wer nur testen will, trägt den Debug-Fingerabdruck zusätzlich in `ANDROID_CERT_SHA256` ein. Ob Android den Link verifiziert hat,
zeigt auf dem Gerät `adb shell pm get-app-links de.openquiz.app` (Play-Variante: `de.openquiz.app.play`; `verified` bei `www.openquiz.de`). Schlägt das fehl, lässt sich der Link
unter Einstellungen → Apps → OpenQuiz → „Standardmäßig öffnen“ → Links hinzufügen von Hand freigeben. Ohne die App öffnet der
Link wie bisher die Web-Oberfläche. Der Code aus der E-Mail funktioniert weiterhin.

## Keine doppelten Benachrichtigungen mit der PWA

Wer im Browser Web-Push erlaubt hat und danach die App installiert, bekäme jede Meldung zweimal. Deshalb meldet die
Weboberfläche ihr Web-Push-Abo ab, sobald Chrome auf Android ihr die App als installiert nennt, und wieder an, wenn die App
weg ist (`apps/web/src/lib/app-handover.ts`). Im Nutzermenü lässt es sich trotz App wieder einschalten. Zwei Dinge gehören
zusammen:

- `related_applications` in `apps/web/static/manifest.webmanifest` nennt beide applicationIds.
- Die App nennt ihre Domain in `asset_statements` (`build.gradle`, aus demselben `APP_LINK_HOST` wie die App Links). Eine für
  eine andere Domain gebaute App erkennt die PWA nicht, dort bleibt Web-Push an.

Die Prüfung läuft beim Öffnen der PWA und wenn sie wieder in den Vordergrund kommt. Sie sagt nur, dass die App installiert
ist, nicht, dass man dort angemeldet ist. Browser ohne `getInstalledRelatedApps` ändern nichts.

## Lizenzen

Die APK enthält zwei Lizenzlisten, beide im Impressum der App verlinkt: `licenses.txt` (npm-Pakete der Oberfläche und
Capacitor, erzeugt vom Web-Build, siehe [deploy.md](deploy.md)) und `android-licenses.txt` (AndroidX, WorkManager, bei
`play` Firebase). Die zweite schreibt `app/licenses.gradle` beim Bauen aus den POM-Dateien der aufgelösten Abhängigkeiten,
ohne zusätzliches Gradle-Plugin, damit F-Droid unverändert baut. Den Text der Apache-Lizenz liefert
`app/licenses/Apache-2.0.txt`. Eine neue Bibliothek taucht ohne weiteres Zutun in der Liste auf.

## Version

`versionName` und `versionCode` kommen aus dem Git-Tag (`APP_VERSION`, siehe [release.md](release.md)); `scripts/android-build.sh` setzt sie selbst.

## Signieren

Den Schlüssel erzeugst du selbst und hältst ihn geheim; er gehört nie ins Repository:

```bash
keytool -genkeypair -v -keystore openquiz-release.jks -alias openquiz -keyalg RSA -keysize 4096 -validity 10000
```

Beim Bauen per Umgebungsvariablen übergeben: `OQ_KEYSTORE`, `OQ_KEYSTORE_PASSWORD`, `OQ_KEY_ALIAS`, `OQ_KEY_PASSWORD`.

## Reproduzierbarer Build (F-Droid)

F-Droid vergleicht seinen Nachbau mit unserer signierten APK und liefert bei Übereinstimmung unsere aus. Dafür:

- Die Release-APK entsteht mit `scripts/fdroid-build.sh`, also mit demselben Rezept und Image wie bei F-Droid (JDK 21,
  Node in fester Version), nicht mit `scripts/android-build.sh` (JDK 25).
- Nichts im Build darf von Zeit oder Rechner abhängen. SvelteKit bekommt deshalb im App-Build die Version als
  `version.name` statt der Bauzeit (`apps/web/vite.config.ts`).
- F-Droid hat einen eigenen Signaturschlüssel, getrennt vom Upload-Schlüssel für Play. Er muss dauerhaft erhalten
  bleiben: Geht er verloren, gibt es für installierte Apps keine Updates mehr.
  ```bash
  # Ohne lokales JDK: keytool aus dem Container. Das Schlüsselpasswort ist gleich dem Passwort der Datei.
  mkdir -p ~/.openquiz-signing
  docker run --rm -it --user "$(id -u):$(id -g)" -e HOME=/tmp -v ~/.openquiz-signing:/k \
    registry.gitlab.com/fdroid/fdroidserver:buildserver-trixie \
    keytool -genkeypair -keystore /k/openquiz-fdroid.jks -alias openquiz -keyalg RSA -keysize 4096 -validity 10000
  ```
- Sein SHA-256-Fingerabdruck steht im F-Droid-Eintrag (`AllowedAPKSigningKeys`) und muss auf dem Server in
  `ANDROID_CERT_SHA256` stehen, damit Einladungslinks die App öffnen.

Prüfen, ob zwei Builds übereinstimmen: einmal signiert und einmal ohne `OQ_KEYSTORE` bauen, dann
`apksigcopier compare signiert.apk --unsigned unsigniert.apk`.

## In die Stores bringen

`scripts/store-setup.sh` führt in 15 Stufen durch F-Droid (Merge Request an fdroiddata) und Google Play (Konto, Firebase, Upload-Schlüssel,
Store-Eintrag, App Bundle, Test, `ANDROID_CERT_SHA256`). Es muss auf einem Checkout des neuesten Release-Tags laufen
(`git checkout --detach <tag>`), damit F-Droid und Play denselben Stand bekommen. Schlüssel und Passwörter legt es in
`~/.openquiz-signing/` ab, Zeilen für die `.env` des Servers in `server.env` daneben. Ab einer bestimmten Stufe weitermachen:
`START_AT=13 scripts/store-setup.sh`. Der F-Droid-Fingerabdruck (Stufe 13) steht erst nach der ersten Veröffentlichung fest.

Die Screenshots für Play entstehen mit `scripts/play-screenshots.sh` (alle 9:16): Telefon `phoneScreenshots/` (1080×1920), 7-Zoll-Tablet
`sevenInchScreenshots/` (1080×1920) und 10-Zoll-Tablet `tenInchScreenshots/` (1440×2560) unter `fastlane/metadata/android/de-DE/images/`. Das Skript (`SHOT_LANG=en` für Englisch nach `en-US/images/`) legt über `apps/api/src/cli/screenshot-seed.ts` erfundene Spieler und Partien in der lokalen Datenbank an
(Konten `screenshots-*@openquiz.test`, frühere Läufe räumt es ab) und fotografiert sie mit Playwright. Die Store-Texte für Play stehen in `docs/store/play-de-DE/` und `docs/store/play-en-US/`. Voraussetzung ist die laufende Umgebung
(`scripts/dev.sh start`) mit Fragen. Play verlangt 9:16 (oder 16:9), mindestens 1080 Pixel und vier Bilder; die Bilder in `docs/screenshots/` erfüllen das nicht.

Das Werbevideo erzeugt `scripts/play-video.sh` (deutsch und englisch, 1920×1080, gut 40 Sekunden, ohne Ton) nach `store-video/`, das nicht in Git liegt. Play nimmt nur eine YouTube-Adresse: Video selbst hochladen (öffentlich oder nicht gelistet, ohne Monetarisierung und ohne Altersbeschränkung) und die Adresse im Store-Eintrag unter „Video“ eintragen, je Sprache.

## Stand

Beide Varianten (`assembleFdroidDebug`, `assemblePlayDebug`) bauen mit JDK 25 und Android SDK 37 erfolgreich.
Die F-Droid-APK enthält keine Firebase-Klassen, die Play-APK schon. Auf einem Gerät oder Emulator wurde die App noch nicht ausprobiert.
