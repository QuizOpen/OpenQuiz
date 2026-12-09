#!/usr/bin/env bash
# Baut die APKs ohne lokales JDK/Android SDK: Web-Bundle und Capacitor-Sync auf dem Host,
# Gradle im Container (apps/android/build.Dockerfile).
#   scripts/android-build.sh                         # Debug-APKs beider Varianten
#   scripts/android-build.sh assembleFdroidRelease   # beliebige Gradle-Tasks
# Ergebnis: apps/android/android/app/build/outputs/apk/<variante>/<typ>/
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

docker run --rm --network host --user "$(id -u):$(id -g)" -e GRADLE_USER_HOME=/gradle -e ANDROID_USER_HOME=/gradle/android -e HOME=/tmp -v "$gradle_cache":/gradle \
  -e APP_VERSION -e OQ_KEYSTORE -e OQ_KEYSTORE_PASSWORD -e OQ_KEY_ALIAS -e OQ_KEY_PASSWORD \
  -v "$PWD":/work -w /work/apps/android/android "$image" \
  sh -c 'echo "sdk.dir=$ANDROID_HOME" > local.properties && ./gradlew --no-daemon "$@"' gradle "${tasks[@]}"

ls -la apps/android/android/app/build/outputs/apk/*/*/*.apk
