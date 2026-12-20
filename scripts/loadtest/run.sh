#!/usr/bin/env bash
# Lasttest gegen eine eigene Umgebung: API und Postgres teilen sich SERVER_CPUS (so groß wie der Server),
# der Lastgenerator läuft auf den übrigen Kernen. Alles unter Speichergrenze. Siehe README.md.
#
#   scripts/loadtest/run.sh up                      Datenbank, Testdaten und Snapshot anlegen (einmalig)
#   scripts/loadtest/run.sh mix 1000,2000 [name]    Stufen mit so vielen gleichzeitigen Spielern
#   scripts/loadtest/run.sh down                    Datenbank samt Daten entfernen
set -euo pipefail
cd "$(dirname "$0")/../.."

SERVER_CPUS=${SERVER_CPUS:-0-7}
CLIENT_CPUS=${CLIENT_CPUS:-8-$(($(nproc) - 1))}
PG_PORT=${PG_PORT:-5499}
API_PORT=${API_PORT:-3900}
CONTAINER=openquiz-loadtest
LOGS=$PWD/.logs/loadtest
export BASE=http://127.0.0.1:$API_PORT
export DB_URL=postgres://openquiz:openquiz@127.0.0.1:$PG_PORT/openquiz
export API_PORT CONTAINER

# $1 = Speichergrenze, Rest = Befehl. Ohne Swap, damit ein Überlauf nur diesen Befehl trifft.
capped() { systemd-run --user --scope --quiet -p MemoryMax="$1" -p MemorySwapMax=0 "${@:2}"; }
psql_admin() { docker exec "$CONTAINER" psql -U openquiz -d postgres -v ON_ERROR_STOP=1 -qc "$1"; }

api_pid=''
stop_api() {
  [ -n "$api_pid" ] || return 0
  kill "$api_pid" 2>/dev/null || true
  wait "$api_pid" 2>/dev/null || true
  api_pid=''
}
trap stop_api EXIT

start_api() {
  if grep -q . < <(ss -ltnH "sport = :$API_PORT"); then
    echo "Port $API_PORT ist belegt (API_PORT setzen)" >&2
    exit 1
  fi
  (
    cd apps/api
    exec env NODE_ENV=production PORT="$API_PORT" DATABASE_URL="$DB_URL" PUBLIC_BASE_URL="$BASE" \
      AUTH_SECRET=loadtest-loadtest-loadtest SMTP_HOST=127.0.0.1 SMTP_PORT=1025 SMTP_FROM=loadtest@localhost \
      systemd-run --user --scope --quiet -p MemoryMax=3G -p MemorySwapMax=0 \
      taskset -c "$SERVER_CPUS" node --import tsx src/server.ts
  ) >"$LOGS/api.log" 2>&1 &
  api_pid=$!
  for _ in $(seq 1 120); do
    curl -sf -o /dev/null "$BASE/api/health" && return 0
    kill -0 "$api_pid" 2>/dev/null || break
    sleep 0.5
  done
  echo "API startet nicht:" >&2
  tail -20 "$LOGS/api.log" >&2
  exit 1
}

mkdir -p "$LOGS"
case ${1:-} in
  up)
    docker run -d --name "$CONTAINER" -p "127.0.0.1:$PG_PORT:5432" \
      --cpuset-cpus "$SERVER_CPUS" --memory 4g --memory-swap 4g \
      -e POSTGRES_USER=openquiz -e POSTGRES_PASSWORD=openquiz -e POSTGRES_DB=openquiz \
      postgres:19-alpine@sha256:6b82e2d3451fb17269ec8993e3aaad8e02f8d729c8c207a0a3cb83a3e938b6b8 -c shared_preload_libraries=pg_stat_statements >/dev/null
    until docker exec "$CONTAINER" pg_isready -h 127.0.0.1 -U openquiz >/dev/null 2>&1; do sleep 1; done
    start_api
    echo "Warte auf die Erstbefüllung mit Fragen …"
    until grep -qx 1 < <(docker exec "$CONTAINER" psql -U openquiz -tAc 'SELECT count(*) FROM initial_question_import') &&
      grep -q 'Fragen aus en-wikidata' "$LOGS/api.log"; do sleep 3; done
    capped 4G taskset -c "$CLIENT_CPUS" node scripts/loadtest/seed.mjs
    stop_api
    docker exec "$CONTAINER" psql -U openquiz -qc 'CREATE EXTENSION IF NOT EXISTS pg_stat_statements; ANALYZE'
    psql_admin 'CREATE DATABASE openquiz_seed TEMPLATE openquiz'
    ;;
  mix)
    docker start "$CONTAINER" >/dev/null
    until docker exec "$CONTAINER" pg_isready -h 127.0.0.1 -U openquiz >/dev/null 2>&1; do sleep 1; done
    # Jeder Lauf beginnt mit demselben Datenstand.
    psql_admin 'DROP DATABASE openquiz WITH (FORCE)'
    psql_admin 'CREATE DATABASE openquiz TEMPLATE openquiz_seed'
    start_api
    capped 4G taskset -c "$CLIENT_CPUS" node scripts/loadtest/load.mjs "${2:-1000,2000}" "$LOGS/${3:-result}.json"
    ;;
  down)
    docker rm -f -v "$CONTAINER"
    ;;
  *)
    sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//' >&2
    exit 1
    ;;
esac
