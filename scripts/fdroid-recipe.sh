#!/usr/bin/env bash
# Füllt die Vorlage fdroid/de.openquiz.app.yml für eine Version und gibt den Eintrag aus.
#   scripts/fdroid-recipe.sh <Version> [SHA-256 des Signaturzertifikats]
# Der Commit ist der des Tags fdroid-v<Version>. Ohne Zertifikat fehlen Binaries und AllowedAPKSigningKeys; F-Droid
# würde die APK dann mit seinem eigenen Schlüssel signieren.
set -euo pipefail
cd "$(dirname "$0")/.."

version="${1:?Aufruf: scripts/fdroid-recipe.sh <Version> [SHA-256]}"
# F-Droid erwartet den Fingerabdruck klein und ohne Doppelpunkte.
cert="${2:-}"
cert="${cert//:/}"
cert="${cert,,}"
if [[ -n "$cert" && ! "$cert" =~ ^[0-9a-f]{64}$ ]]; then
  echo "Das ist kein SHA-256-Fingerabdruck: $2" >&2
  exit 1
fi
commit=$(git rev-parse --verify "refs/tags/fdroid-v$version^{commit}")
code=$(node scripts/version.ts properties "$version" | sed -n 's/^versionCode=//p')

filter=(-e '/^#/d' -e "s/@VERSION_CODE@/$code/g" -e "s/@VERSION@/$version/g" -e "s/@COMMIT@/$commit/g")
if [[ -n "$cert" ]]; then
  filter+=(-e "s/@CERT_SHA256@/$cert/g")
else
  filter+=(-e '/^Binaries:/d' -e '/^AllowedAPKSigningKeys:/d')
fi
sed "${filter[@]}" fdroid/de.openquiz.app.yml
