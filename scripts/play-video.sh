#!/usr/bin/env bash
# Erzeugt das Werbevideo für den Play-Eintrag auf Deutsch und Englisch nach store-video/ (nicht in Git).
# Voraussetzung: die lokale Umgebung läuft (scripts/dev.sh start) und hat Fragen,
# auch die Zoomfragen (data/questions/*-zoom.json); Browser und ffmpeg
# von Playwright auf dem Host (npx playwright install chromium ffmpeg).
# Aufruf: scripts/play-video.sh [de|en ...]   (ohne Angabe beide)
# Hochgeladen wird von Hand auf YouTube; die Adresse kommt in der Play Console unter „Video“ in den Eintrag.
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

langs=("$@")
[[ ${#langs[@]} -gt 0 ]] || langs=(de en)
for lang in "${langs[@]}"; do
  [[ "$lang" == de || "$lang" == en ]] || { echo "Unbekannte Sprache: $lang (de, en)" >&2; exit 1; }
  # Die Aufnahme beantwortet Fragen, deshalb jedes Mal neue Partien.
  seed=$(npm run -s screenshot-seed -w @openquiz/api -- "$api" "$lang" zoom)
  SEED="$seed" WEB="$web" SHOT_LANG="$lang" node --env-file=.env scripts/play-video.mjs
done
