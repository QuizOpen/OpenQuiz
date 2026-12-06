# Android-App

Die App ist die gleiche Oberfläche wie die Web-App (Capacitor-Hülle), gebaut mit `VITE_TARGET=app`.
Der Server ist in der App einstellbar (Standard: die Instanz, die beim Bauen als `VITE_API_BASE` angegeben wurde).

## Varianten

| Variante | applicationId | Benachrichtigungen | Google-Bibliotheken |
| --- | --- | --- | --- |
| `fdroid` | `org.openquiz.app` | Abruf im Hintergrund (WorkManager, ca. alle 15 Minuten) über `GET /api/notifications` | keine |
| `play` | `org.openquiz.app.play` | Firebase Cloud Messaging (nur Art und Partie, kein Klartext) | ja (`firebase-messaging`) |

UnifiedPush ist serverseitig vorbereitet (`channel: "unifiedpush"`), die App nutzt es noch nicht.

## Bauen

Voraussetzungen: JDK 17, Android SDK (API 35), Node 20.

```bash
npm install
VITE_API_BASE=https://quiz.example.org npm run sync -w @openquiz/android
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

Der native Teil (Java/Gradle) wurde auf der Entwicklungsmaschine **nicht kompiliert**, weil dort weder JDK noch
Android SDK installiert sind. Er sollte beim ersten echten Build geprüft werden.
