# Android-App

Die App ist die gleiche Oberfläche wie die Web-App (Capacitor-Hülle), gebaut mit `VITE_TARGET=app`.
Der Server ist in der App einstellbar. Standard ist `https://openquiz.majestixx.de`; eine andere Instanz gibst du beim
Bauen als `VITE_API_BASE` an.

## Varianten

| Variante | applicationId | Benachrichtigungen | Google-Bibliotheken |
| --- | --- | --- | --- |
| `fdroid` | `org.openquiz.app` | Abruf im Hintergrund (WorkManager, ca. alle 15 Minuten) über `GET /api/notifications` | keine |
| `play` | `org.openquiz.app.play` | Firebase Cloud Messaging (nur Art und Partie, kein Klartext) | ja (`firebase-messaging`) |

UnifiedPush ist serverseitig vorbereitet (`channel: "unifiedpush"`), die App nutzt es noch nicht.

## Bauen

Ohne lokales JDK und Android SDK, nur mit Node 24 und Docker:

```bash
scripts/android-build.sh                         # Debug-APKs beider Varianten
scripts/android-build.sh assembleFdroidRelease   # beliebige Gradle-Tasks, OQ_KEYSTORE* werden durchgereicht
```

Das Skript baut das Image `oq-androidbox:<hash>` aus `apps/android/build.Dockerfile` (JDK 21, SDK 35), aber nur,
wenn es zu diesem Dockerfile noch keins gibt (der Tag ist der Hash der Datei). Den Gradle-Cache hält es in
`~/.cache/openquiz-gradle`. Der erste Lauf lädt SDK und Gradle (über 1 GB), danach dauert ein Build unter einer Minute. Der Container nutzt das Host-Netz, weil Downloads aus dem
Docker-Standardnetz unter WSL hängen bleiben können. Die APKs liegen danach unter
`apps/android/android/app/build/outputs/apk/<variante>/<typ>/`.

Mit eigener Toolchain: JDK 21, Android SDK (API 35), Node 24.

```bash
npm install
npm run sync -w @openquiz/android   # anderer Standardserver: VITE_API_BASE=https://… davor
cd apps/android/android
./gradlew assembleFdroidDebug      # Debug-APK ohne Signatur
./gradlew assembleFdroidRelease    # signiert, wenn OQ_KEYSTORE gesetzt ist
```

Play-Variante mit FCM: `google-services.json` (Paketname `org.openquiz.app.play`) nach
`apps/android/android/app/src/play/` legen (wird nie committet) und mit `-PwithFirebase=true` bauen:

```bash
./gradlew bundlePlayRelease -PwithFirebase=true
```

Auf dem Server dazu `FCM_SERVICE_ACCOUNT` setzen (siehe `.env.example`).

## Signieren

Den Schlüssel erzeugst du selbst und hältst ihn geheim; er gehört nie ins Repository:

```bash
keytool -genkeypair -v -keystore openquiz-release.jks -alias openquiz -keyalg RSA -keysize 4096 -validity 10000
```

Beim Bauen per Umgebungsvariablen übergeben: `OQ_KEYSTORE`, `OQ_KEYSTORE_PASSWORD`, `OQ_KEY_ALIAS`, `OQ_KEY_PASSWORD`.

## Stand

Beide Varianten (`assembleFdroidDebug`, `assemblePlayDebug`) bauen mit JDK 21 und Android SDK 35 erfolgreich.
Die F-Droid-APK enthält keine Firebase-Klassen, die Play-APK schon. Auf einem Gerät oder Emulator wurde die App noch nicht ausprobiert.
