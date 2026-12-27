#!/bin/sh
# Spielt eine neue Version aus der CI auf dem Server ein:
# Datenbank sichern, Image holen, App neu starten (Migrationen laufen dabei automatisch), Gesundheit prüfen.
#
#   scripts/deploy.sh                 neueste Version (Tag aus OPENQUIZ_TAG in .env, sonst latest)
#   scripts/deploy.sh 0.3.1           bestimmte Version (Release-Tag ohne v) oder sha-1a2b3c4, z. B. zum Zurückrollen
#
# Das Image kommt aus OPENQUIZ_IMAGE in .env (Standard: ghcr.io/quizopen/openquiz, siehe docs/deploy.md).
set -eu
cd "$(dirname "$0")/.."

if [ "${1:-}" ]; then
  export OPENQUIZ_TAG="$1"
fi

# Alle Dienste außer der App nutzen das Postgres-Image.
IMAGE=$(docker compose config --images | grep -v '^postgres:' | head -n 1)
case "$IMAGE" in
  */*) ;;
  *)
    echo "Kein Registry-Image konfiguriert ($IMAGE). Bitte OPENQUIZ_IMAGE in .env setzen." >&2
    exit 1
    ;;
esac

# Laufende Version merken, damit bei einem Fehler klar ist, wohin zurückgerollt werden kann.
PREVIOUS=""
RUNNING=$(docker compose ps -q app 2>/dev/null || true)
if [ "$RUNNING" ]; then
  REV=$(docker inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' "$RUNNING" 2>/dev/null || true)
  case "$REV" in
    ''|'<no value>') ;;
    *) PREVIOUS="sha-$(printf '%s' "$REV" | cut -c1-7)" ;;
  esac
fi

# Liegen die Daten noch im Volume von PostgreSQL 16, würde Postgres 19 mit leerer Datenbank starten.
PROJECT=$(docker compose config | sed -n 's/^name: //p' | head -n 1)
# Das neue Volume allein sagt nichts: Ein abgebrochener Umzug oder ein bloßes `up` legt es auch an.
if docker volume inspect "${PROJECT}_pgdata" >/dev/null 2>&1 && [ ! -e .postgres-upgraded ]; then
  echo "Die Datenbank liegt noch im Volume ${PROJECT}_pgdata (PostgreSQL 16)." >&2
  echo "Erst scripts/postgres-upgrade.sh ausführen, siehe docs/deploy.md, Abschnitt PostgreSQL 19." >&2
  echo "Ist der Umzug schon gelaufen und die App hat ihre Daten: touch .postgres-upgraded" >&2
  exit 1
fi

echo "==> Sichere die Datenbank"
docker compose up -d --wait postgres
docker compose run --rm --no-deps --entrypoint /bin/sh backup /backup.sh

echo "==> Hole $IMAGE"
docker compose pull app

echo "==> Starte die App neu"
docker compose up -d app

echo "==> Prüfe /api/health"
i=0
until docker compose exec -T app wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -ge 30 ]; then
    echo "Die App antwortet nach 60 Sekunden nicht. Letzte Log-Zeilen:" >&2
    docker compose logs --tail 50 app >&2
    if [ "$PREVIOUS" ]; then
      echo "Zurückrollen auf die vorherige Version: scripts/deploy.sh $PREVIOUS" >&2
      echo "Hat die neue Version die Datenbank schon migriert, ggf. vorher die Sicherung aus ./backups einspielen." >&2
    fi
    exit 1
  fi
  sleep 2
done

REV=$(docker inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' "$(docker compose ps -q app)" 2>/dev/null || true)
VERSION=$(docker inspect --format '{{ index .Config.Labels "org.opencontainers.image.version" }}' "$(docker compose ps -q app)" 2>/dev/null || true)
case "$VERSION" in ''|'<no value>') VERSION="" ;; esac
echo "==> Fertig. Läuft jetzt: ${VERSION:+Version $VERSION, }${REV:-unbekannter Stand}${PREVIOUS:+ (vorher: $PREVIOUS)}"

# Alte, nicht mehr verwendete Images aufräumen.
docker image prune -f >/dev/null
