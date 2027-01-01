#!/usr/bin/env bash
# Legt zum Release-Tag v<Version> den Tag fdroid-v<Version> an: ein Commit obendrauf, der nur
# apps/android/version.properties hinzufügt. Aus dieser Datei liest F-Droid die Version (docs/release.md). Der Commit
# liegt auf keinem Branch, main und `git describe` bleiben unberührt. Pushen muss der Aufrufer (in der CI: Job release).
#   scripts/fdroid-tag.sh 1.38.0     gibt den Commit-Hash aus
set -euo pipefail
cd "$(dirname "$0")/.."

version="${1:?Aufruf: scripts/fdroid-tag.sh <Version>}"
tag="fdroid-v$version"
base=$(git rev-parse --verify "refs/tags/v$version^{commit}")
content=$(node scripts/version.ts properties "$version")

# Eigener Index: Arbeitsordner und Index des Checkouts bleiben, wie sie sind.
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GIT_INDEX_FILE="$tmp/index"
git read-tree "$base"
blob=$(printf '%s\n' "$content" | git hash-object -w --stdin)
git update-index --add --cacheinfo "100644,$blob,apps/android/version.properties"
tree=$(git write-tree)

# Name und Zeit fest vorgegeben: Ein erneuter Lauf ergibt denselben Commit.
date=$(git show -s --format=%cI "$base")
export GIT_AUTHOR_NAME='github-actions[bot]' GIT_AUTHOR_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
export GIT_AUTHOR_DATE="$date" GIT_COMMITTER_DATE="$date"
commit=$(git -c commit.gpgsign=false commit-tree "$tree" -p "$base" -m "Release $version for F-Droid")

existing=$(git rev-parse --verify --quiet "refs/tags/$tag^{commit}" || true)
if [[ -z "$existing" ]]; then
  git update-ref "refs/tags/$tag" "$commit"
elif [[ "$existing" != "$commit" ]]; then
  echo "Der Tag $tag zeigt schon auf einen anderen Commit: $existing" >&2
  exit 1
fi
echo "$commit"
