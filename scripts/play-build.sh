#!/usr/bin/env bash
# Baut das signierte App Bundle für Google Play aus einem Release-Tag (Teil jedes Releases, docs/release.md).
#   scripts/play-build.sh            # neuester Release-Tag
#   scripts/play-build.sh v1.29.1    # bestimmter Tag
# Gebaut wird in einem Wegwerf-Worktree, der eigene Checkout bleibt unberührt. Schlüssel und Passwörter kommen aus
# ~/.openquiz-signing/signing.env (scripts/store-setup.sh legt sie an), die google-services.json aus dem Hauptordner.
# Ergebnis: <Hauptordner>/apps/android/android/app/build/outputs/bundle/playRelease/openquiz-play-<Version>.aab
# Hochgeladen wird nichts, das geschieht von Hand in der Play Console.
set -euo pipefail
cd "$(dirname "$0")/.."

die() { echo "$1" >&2; exit 1; }

main_dir="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"
signing_env="${OQ_SIGNING_DIR:-$HOME/.openquiz-signing}/signing.env"
services="${OQ_GOOGLE_SERVICES:-$main_dir/apps/android/android/app/src/play/google-services.json}"
out_dir="${OQ_PLAY_OUT:-$main_dir/apps/android/android/app/build/outputs/bundle/playRelease}"

[ -f "$signing_env" ] || die "$signing_env fehlt. Schlüssel anlegen: scripts/store-setup.sh"
[ -f "$services" ] || die "$services fehlt. Ohne sie hätte die Play-App kein Push (scripts/store-setup.sh)."
command -v unzip >/dev/null || die "unzip fehlt; damit wird geprüft, ob Firebase im Bundle steckt."

git fetch --quiet --tags origin
tag="${1:-$(git tag --list 'v[0-9]*.[0-9]*.[0-9]*' --sort=-v:refname | head -n 1)}"
[[ "$tag" =~ ^v([0-9]+)\.([0-9]+)\.([0-9]+)$ ]] || die "Kein Release-Tag: ${tag:-(keiner gefunden)}"
version="${tag#v}"
version_code=$((BASH_REMATCH[1] * 10000 + BASH_REMATCH[2] * 100 + BASH_REMATCH[3]))
git rev-parse --verify --quiet "refs/tags/$tag" >/dev/null || die "Den Tag $tag gibt es nicht."

cache="${XDG_CACHE_HOME:-$HOME/.cache}"
mkdir -p "$cache"
work="$(mktemp -d "$cache/openquiz-play.XXXXXX")"
src="$work/src"
cleanup() {
  git worktree remove --force "$src" 2>/dev/null || true
  rm -rf "$work"
}
trap cleanup EXIT

echo "==> $tag auschecken"
git worktree add --quiet --detach "$src" "refs/tags/$tag"
cp "$services" "$src/apps/android/android/app/src/play/google-services.json"
(cd "$src" && npm ci --no-audit --no-fund --prefer-offline --loglevel=error)

echo "==> App Bundle bauen"
set -a
# shellcheck disable=SC1090
source "$signing_env"
set +a
"$src/scripts/android-build.sh" bundlePlayRelease -PwithFirebase=true

bundle_dir="$src/apps/android/android/app/build/outputs/bundle/playRelease"
aab="$bundle_dir/app-play-release.aab"
[ -f "$aab" ] || die "Gradle hat kein Bundle erzeugt: $aab"

echo "==> Signatur und Firebase prüfen"
image="oq-androidbox:$(sha256sum "$src/apps/android/build.Dockerfile" | cut -c1-12)"
cert="$(docker run --rm -v "$bundle_dir":/bundle:ro "$image" keytool -printcert -jarfile /bundle/app-play-release.aab |
  awk '/SHA256:/ && !seen {print $2; seen = 1}')"
[ -n "${UPLOAD_CERT_SHA256:-}" ] || die "UPLOAD_CERT_SHA256 fehlt in $signing_env."
[ "$cert" = "$UPLOAD_CERT_SHA256" ] || die "Falsche Signatur (${cert:-keine}), erwartet wird der Upload-Schlüssel $UPLOAD_CERT_SHA256."
# Ohne -q: grep liest zu Ende, sonst bricht unzip mit SIGPIPE ab und pipefail meldet einen Fehler.
unzip -p "$aab" base/resources.pb | grep -a google_app_id >/dev/null || die "Im Bundle ist keine Firebase-Konfiguration."

mkdir -p "$out_dir"
result="$out_dir/openquiz-play-$version.aab"
cp "$aab" "$result"
echo "==> Fertig: $result (versionName $version-play, versionCode $version_code)"
