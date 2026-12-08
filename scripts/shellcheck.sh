#!/usr/bin/env bash
# Shellcheck über alle versionierten Shell-Scripte (npm run lint:sh, läuft auch in der CI).
# Ohne lokal installiertes shellcheck per Docker.
set -euo pipefail
cd "$(dirname "$0")/.."

mapfile -t files < <(git ls-files '*.sh')
if command -v shellcheck >/dev/null; then
  exec shellcheck "${files[@]}"
fi
exec docker run --rm -v "$PWD":/mnt -w /mnt koalaman/shellcheck:v0.10.0 "${files[@]}"
