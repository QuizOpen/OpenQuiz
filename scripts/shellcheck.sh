#!/usr/bin/env bash
# Shellcheck über alle versionierten Shell-Scripte (npm run lint:sh, läuft auch in der CI).
# Immer dieselbe Version per Docker: ein lokal installiertes shellcheck oder das der CI-Runner
# meldet je nach Version anderes, dann wäre es lokal grün und in der CI rot.
set -euo pipefail
cd "$(dirname "$0")/.."

mapfile -t files < <(git ls-files '*.sh')
exec docker run --rm -v "$PWD":/mnt -w /mnt koalaman/shellcheck:v0.10.0@sha256:2097951f02e735b613f4a34de20c40f937a6c8f18ecb170612c88c34517221fb "${files[@]}"
