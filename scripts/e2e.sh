#!/usr/bin/env bash
# Smoke-Tests im Browser gegen die laufende lokale Umgebung.
# Voraussetzung: npm run dev:api und npm run dev:web laufen (oder scripts/dev.sh start).
# Der Browser kommt aus dem offiziellen Playwright-Image; seine Version muss zu @playwright/test in package.json passen.
set -euo pipefail
cd "$(dirname "$0")/.."

web_port=$(sed -n 's/^WEB_PORT=//p' .env 2>/dev/null | tail -1 || true)
base="${E2E_BASE_URL:-http://localhost:${web_port:-5173}}"
if ! curl -sf -o /dev/null "$base"; then
  echo "Weboberfläche unter $base nicht erreichbar. Erst npm run dev:api und npm run dev:web starten." >&2
  exit 1
fi

token=$(npm run -s dev-session -w @openquiz/api -- e2e-admin@openquiz.test --admin)

docker run --rm --network host --ipc host \
  --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD":/work -w /work \
  -e E2E_BASE_URL="$base" -e E2E_ADMIN_TOKEN="$token" \
  mcr.microsoft.com/playwright:v1.66.0-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe \
  npx playwright test -c e2e/playwright.config.ts "$@"
