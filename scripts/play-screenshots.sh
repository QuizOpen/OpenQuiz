#!/usr/bin/env bash
# Nimmt die Screenshots für Google Play und F-Droid auf, jeweils 9:16:
#   Handy        360×640 dp ×3 → 1080×1920   phoneScreenshots
#   7-Zoll-Tablet 540×960 dp ×2 → 1080×1920   sevenInchScreenshots
#   10-Zoll-Tablet 720×1280 dp ×2 → 1440×2560  tenInchScreenshots
# Voraussetzung: die lokale Umgebung läuft (scripts/dev.sh start) und hat Fragen (data/questions).
# Legt erfundene Spieler und Partien an (apps/api/src/cli/screenshot-seed.ts) und fotografiert sie
# mit dem Playwright-Image (scripts/play-screenshots.mjs). Ziel: fastlane/metadata/android/<Sprache>/images/.
# Aufruf: scripts/play-screenshots.sh [phone|seven|ten ...]   (ohne Angabe alle drei)
# Sprache: SHOT_LANG=en schreibt englische Bilder nach .../en-US/images/ (Standard: de, nach de-DE).
set -euo pipefail
cd "$(dirname "$0")/.."

api_port=$(sed -n 's/^PORT=//p' .env 2>/dev/null | tail -1 || true)
web_port=$(sed -n 's/^WEB_PORT=//p' .env 2>/dev/null | tail -1 || true)
api="http://127.0.0.1:${api_port:-3000}"
web="${E2E_BASE_URL:-http://localhost:${web_port:-5173}}"
for url in "$api/api/health" "$web"; do
  if ! curl -sf -o /dev/null "$url"; then
    echo "$url nicht erreichbar. Erst scripts/dev.sh start." >&2
    exit 1
  fi
done

if [[ "${SHOT_LANG:-de}" == en ]]; then
  locale=en-US
  images=fastlane/metadata/android/en-US/images
else
  locale=de-DE
  images=fastlane/metadata/android/de-DE/images
fi
version=$(node -p "require('@playwright/test/package.json').version")

shoot() { # Ordner Breite Höhe Faktor
  local out="$images/$1" seed
  # Jede Aufnahme beantwortet eine Frage, deshalb jedes Mal neue Partien.
  seed=$(npm run -s screenshot-seed -w @openquiz/api -- "$api" "${SHOT_LANG:-de}")
  mkdir -p "$out"
  rm -f "$out"/*.png
  docker run --rm --network host --ipc host \
    --user "$(id -u):$(id -g)" -e HOME=/tmp \
    -v "$PWD":/work -w /work \
    -e SEED="$seed" -e WEB="$web" -e OUT="/work/$out" -e VIEW_W="$2" -e VIEW_H="$3" -e SCALE="$4" -e LOCALE="$locale" \
    "mcr.microsoft.com/playwright:v${version}-noble" \
    node scripts/play-screenshots.mjs
  echo "Screenshots in $out"
}

targets=("$@")
[[ ${#targets[@]} -gt 0 ]] || targets=(phone seven ten)
for target in "${targets[@]}"; do
  case "$target" in
    phone) shoot phoneScreenshots 360 640 3 ;;
    seven) shoot sevenInchScreenshots 540 960 2 ;;
    ten) shoot tenInchScreenshots 720 1280 2 ;;
    *) echo "Unbekanntes Ziel: $target (phone, seven, ten)" >&2; exit 1 ;;
  esac
done
