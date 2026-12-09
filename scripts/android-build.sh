#!/usr/bin/env bash
# Baut die APKs ohne lokales JDK/Android SDK: Web-Bundle und Capacitor-Sync auf dem Host,
# Gradle im Container (apps/android/build.Dockerfile).
#   scripts/android-build.sh                         # Debug-APKs beider Varianten
#   scripts/android-build.sh assembleFdroidRelease   # beliebige Gradle-Tasks
#   OQ_KEYSTORE=… OQ_KEYSTORE_PASSWORD=… OQ_KEY_ALIAS=… OQ_KEY_PASSWORD=… \
#     scripts/android-build.sh bundlePlayRelease -PwithFirebase=true   # signiertes App Bundle für Play
# Ergebnis: apps/android/android/app/build/outputs/apk/<variante>/<typ>/ bzw. …/bundle/<variante>Release/
# OQ_KEYSTORE ist ein Pfad auf dem Host; das Skript hängt seinen Ordner in den Container ein.
set -euo pipefail
cd "$(dirname "$0")/.."

# Das Image heißt nach dem Hash seines Dockerfiles: gebaut wird nur, wenn es sich geändert hat.
image="oq-androidbox:$(sha256sum apps/android/build.Dockerfile | cut -c1-12)"
tasks=("$@")
[ $# -eq 0 ] && tasks=(assembleFdroidDebug assemblePlayDebug)

docker image inspect "$image" >/dev/null 2>&1 ||
  docker build --network host -t "$image" -f apps/android/build.Dockerfile apps/android

# Version aus dem Git-Tag, für das Web-Bundle (Footer) und Gradle (versionName/versionCode).
APP_VERSION="$(node scripts/version.ts)"
export APP_VERSION

npm run sync -w @openquiz/android

# Der Debug-Schlüssel liegt im Gradle-Cache (ANDROID_USER_HOME) und bleibt so zwischen den Builds gleich: Nur dann lässt sich
# ein Debug-APK über das vorige installieren, und sein Fingerabdruck für die App Links bleibt gültig (docs/android.md).
gradle_cache="${XDG_CACHE_HOME:-$HOME/.cache}/openquiz-gradle"
mkdir -p "$gradle_cache"

# OQ_KEYSTORE ist ein Pfad auf dem Host. Sein Ordner wird schreibgeschützt eingehängt, im Container zeigt OQ_KEYSTORE dorthin.
keystore_args=()
if [ -n "${OQ_KEYSTORE:-}" ]; then
  keystore_path="$(realpath "$OQ_KEYSTORE")"
  keystore_args=(-v "$(dirname "$keystore_path")":/keystore:ro -e "OQ_KEYSTORE=/keystore/$(basename "$keystore_path")")
fi

docker run --rm --network host --user "$(id -u):$(id -g)" -e GRADLE_USER_HOME=/gradle -e ANDROID_USER_HOME=/gradle/android -e HOME=/tmp -v "$gradle_cache":/gradle \
  -e APP_VERSION -e OQ_KEYSTORE -e OQ_KEYSTORE_PASSWORD -e OQ_KEY_ALIAS -e OQ_KEY_PASSWORD "${keystore_args[@]}" \
  -v "$PWD":/work -w /work/apps/android/android "$image" \
  sh -c 'echo "sdk.dir=$ANDROID_HOME" > local.properties && ./gradlew --no-daemon "$@"' gradle "${tasks[@]}"

# APKs und App Bundles (bundle<Variante>Release), je nachdem, was die Tasks gebaut haben.
ls -la apps/android/android/app/build/outputs/apk/*/*/*.apk apps/android/android/app/build/outputs/bundle/*/*.aab 2>/dev/null || true
