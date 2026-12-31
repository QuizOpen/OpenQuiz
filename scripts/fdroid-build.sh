#!/usr/bin/env bash
# Baut die F-Droid-APK so, wie F-Droid sie baut (gleiches Rezept, gleiches Image), und signiert sie mit dem eigenen
# Schlüssel. Nur eine so gebaute APK stimmt mit dem Nachbau von F-Droid überein (docs/android.md).
#   scripts/fdroid-build.sh [Version]     ohne Angabe die neueste mit Tag fdroid-v…
#   OQ_KEYSTORE=… OQ_KEYSTORE_PASSWORD=… OQ_KEY_ALIAS=… OQ_KEY_PASSWORD=… scripts/fdroid-build.sh 1.38.0
# Ohne OQ_KEYSTORE bleibt die APK unsigniert. Ergebnis in apps/android/android/app/build/fdroid-release/ (oder OQ_OUT).
# Gebaut wird aus den Tags dieses Checkouts, nicht von GitHub. Braucht Docker, dauert rund zehn Minuten.
set -euo pipefail
cd "$(dirname "$0")/.."

version="${1:-$(git tag --list 'fdroid-v*' --sort=-v:refname | head -n 1)}"
version="${version#fdroid-v}"
[[ -n "$version" ]] || { echo "Es gibt noch keinen Tag fdroid-v… (scripts/fdroid-tag.sh)." >&2; exit 1; }
image=registry.gitlab.com/fdroid/fdroidserver:buildserver-trixie

out="${OQ_OUT:-apps/android/android/app/build/fdroid-release}"
mkdir -p "$out"
out=$(realpath "$out")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
chmod 755 "$work"

git clone -q --bare . "$work/repo.git"
# Der Nachbau lädt nichts zum Vergleichen herunter: Diese APK ist das Original.
scripts/fdroid-recipe.sh "$version" | sed 's|^Repo: .*|Repo: /in/repo.git|' >"$work/de.openquiz.app.yml"
code=$(node scripts/version.ts properties "$version" | sed -n 's/^versionCode=//p')

cat >"$work/build.sh" <<'INSIDE'
set -euo pipefail
source /etc/profile.d/bsenv.sh
export ANDROID_HOME=/opt/android-sdk
apt-get update -qq
apt-get install -y -qq sudo openjdk-21-jdk-headless >/dev/null
update-alternatives --set java /usr/lib/jvm/java-21-openjdk-amd64/bin/java
sdkmanager "platform-tools" "build-tools;31.0.0" "build-tools;34.0.0" >/dev/null
rm -rf "$fdroidserver"
git clone -q --depth 1 https://gitlab.com/fdroid/fdroidserver.git "$fdroidserver"
git -C "$home_vagrant/gradlew-fdroid" pull -q
git config --system --add safe.directory '*'
mkdir -p "$home_vagrant/metadata"
cp /in/de.openquiz.app.yml "$home_vagrant/metadata/"
chown -R vagrant "$home_vagrant"
cd "$home_vagrant"
# fdroid entfernt sudo während des Baus, deshalb läuft alles Weitere als root.
sudo --preserve-env --user vagrant env PATH="$fdroidserver:$(sudo --user vagrant -i printenv PATH)" \
  PYTHONPATH="$fdroidserver:$fdroidserver/examples" PYTHONUNBUFFERED=true HOME="$home_vagrant" \
  GRADLE_USER_HOME="$home_vagrant/.gradle" \
  fdroid build --verbose --test --refresh-scanner --on-server --no-tarball "de.openquiz.app:$CODE"
apk="$home_vagrant/tmp/de.openquiz.app_$CODE.apk"
if [[ -z "${OQ_KEY_ALIAS:-}" ]]; then
  result="/out/openquiz-$VERSION-unsigned.apk"
  cp "$apk" "$result"
else
  result="/out/openquiz-$VERSION.apk"
  # apksigner aus 34.0.0: Signaturen neuerer Versionen kann F-Droid teils nicht übernehmen.
  signer="$ANDROID_HOME/build-tools/34.0.0/apksigner"
  "$signer" sign --ks /keystore --ks-key-alias "$OQ_KEY_ALIAS" --ks-pass env:OQ_KEYSTORE_PASSWORD \
    --key-pass env:OQ_KEY_PASSWORD --v4-signing-enabled false --out "$result" "$apk"
  echo "SHA-256 des Zertifikats: $("$signer" verify --print-certs "$result" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p')"
fi
chown "$HOST_USER" "$result"
INSIDE

args=()
if [[ -n "${OQ_KEYSTORE:-}" ]]; then
  : "${OQ_KEYSTORE_PASSWORD:?}" "${OQ_KEY_ALIAS:?}" "${OQ_KEY_PASSWORD:?}"
  args=(-v "$(realpath "$OQ_KEYSTORE")":/keystore:ro -e OQ_KEYSTORE_PASSWORD -e OQ_KEY_ALIAS -e OQ_KEY_PASSWORD)
  export OQ_KEYSTORE_PASSWORD OQ_KEY_ALIAS OQ_KEY_PASSWORD
fi
docker run --rm --memory 12g -e VERSION="$version" -e CODE="$code" -e HOST_USER="$(id -u):$(id -g)" "${args[@]}" \
  -v "$work":/in:ro -v "$out":/out "$image" bash /in/build.sh

ls -la "$out"/openquiz-"$version"*.apk
