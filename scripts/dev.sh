#!/usr/bin/env bash
# Lokale Entwicklungsumgebung im Hintergrund: Postgres und Mailpit (Docker), API (Port 3000), Web (Port 5173).
# In einem Worktree vergibt start beim ersten Mal eigene Ports und eine eigene Datenbank (in der .env des Worktrees).
#
#   scripts/dev.sh start     alles starten, wartet bis API und Web antworten
#   scripts/dev.sh stop      API und Web beenden (Postgres und Mailpit laufen weiter)
#   scripts/dev.sh restart   stop, dann start
#   scripts/dev.sh status    was läuft, antworten die Dienste
#   scripts/dev.sh logs      Ausgabe von API und Web verfolgen
#
# Ausgabe und Prozess-IDs liegen in .logs/ (api.log, web.log, *.pid).
set -euo pipefail
cd "$(dirname "$0")/.."

LOGS=.logs
mkdir -p "$LOGS"

env_get() { [ -f .env ] || return 0; sed -n "s/^$1=//p" .env | tail -1; }
env_set() {
  if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else echo "$1=$2" >>.env; fi
}

# name|Port|Prüf-URL|Befehl; die Ports kommen aus der .env (PORT, WEB_PORT).
load_services() {
  local api web
  api=$(env_get PORT); api=${api:-3000}
  web=$(env_get WEB_PORT); web=${web:-5173}
  SERVICES=(
    "api|$api|http://127.0.0.1:$api/api/health|npm run dev -w @openquiz/api"
    "web|$web|http://localhost:$web/|npm run dev -w @openquiz/web -- --strictPort"
  )
}

field() { cut -d'|' -f"$2" <<<"$1"; }

in_worktree() { [ "$(git rev-parse --path-format=absolute --git-dir)" != "$(git rev-parse --path-format=absolute --git-common-dir)" ]; }

running_pid() {
  local pidfile="$LOGS/$1.pid"
  [ -f "$pidfile" ] || return 1
  local pid
  pid=$(cat "$pidfile")
  kill -0 "$pid" 2>/dev/null && echo "$pid"
}

port_busy() { grep -q LISTEN < <(ss -ltn "sport = :$1"); }

# Ein Worktree bekommt einmalig eigene Ports (3000+n, 5173+n) und eine eigene Datenbank openquiz_<ordner>,
# damit er neben dem Hauptordner und anderen Worktrees laufen kann.
prepare_worktree() {
  in_worktree || return 0
  local main
  main=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
  if [ ! -f .env ]; then
    [ -f "$main/.env" ] || { echo "Keine .env, weder hier noch in $main. Erst .env.example kopieren." >&2; exit 1; }
    cp "$main/.env" .env
  fi
  [ -n "$(env_get WEB_PORT)" ] && return 0
  local taken slot api web db
  taken=$(git worktree list --porcelain | sed -n 's/^worktree //p' | while read -r wt; do
    [ -f "$wt/.env" ] && sed -n 's/^\(PORT\|WEB_PORT\)=//p' "$wt/.env"
  done || true)
  for slot in $(seq 1 50); do
    api=$((3000 + slot)); web=$((5173 + slot))
    grep -qxE "$api|$web" <<<"$taken" && continue
    port_busy "$api" && continue
    port_busy "$web" && continue
    break
  done
  db=openquiz_$(basename "$PWD" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9\n' '_')
  env_set PORT "$api"
  env_set WEB_PORT "$web"
  env_set PUBLIC_BASE_URL "http://localhost:$web"
  env_set DATABASE_URL "postgres://openquiz:openquiz@localhost:5432/$db"
  echo "Worktree eingerichtet: API auf Port $api, Web auf $web, Datenbank $db (in .env)"
}

# Legt die Datenbank aus DATABASE_URL an, falls sie fehlt (nur in Worktrees; der Hauptordner nutzt openquiz).
ensure_database() {
  in_worktree || return 0
  local db
  db=$(env_get DATABASE_URL); db=${db##*/}; db=${db%%\?*}
  local psql=(docker compose -f docker-compose.dev.yml exec -T postgres)
  for _ in $(seq 1 30); do "${psql[@]}" pg_isready -q -U openquiz && break; sleep 1; done
  if [ "$("${psql[@]}" psql -U openquiz -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$db'")" != 1 ]; then
    "${psql[@]}" createdb -U openquiz "$db"
    echo "Datenbank $db angelegt"
  fi
}

# Liegen die Daten noch im Volume von PostgreSQL 16, käme Postgres 19 leer hoch und ersetzte den gemeinsamen
# Container, während andere Checkouts noch auf 16 laufen.
check_postgres_volume() {
  docker volume inspect openquiz_pgdata >/dev/null 2>&1 || return 0
  docker volume inspect openquiz_postgres-data >/dev/null 2>&1 && return 0
  echo "Die Dev-Datenbanken liegen noch im Volume openquiz_pgdata (PostgreSQL 16)." >&2
  echo "Übernehmen: scripts/postgres-upgrade.sh --dev. Verwerfen: docker volume rm openquiz_pgdata." >&2
  echo "Vorher sollten alle Worktrees auf dem Stand mit PostgreSQL 19 sein, siehe docs/dev.md." >&2
  exit 1
}

start() {
  prepare_worktree
  load_services
  check_postgres_volume
  docker compose -f docker-compose.dev.yml up -d --wait
  ensure_database
  for svc in "${SERVICES[@]}"; do
    local name port cmd
    name=$(field "$svc" 1); port=$(field "$svc" 2); cmd=$(field "$svc" 4)
    if pid=$(running_pid "$name"); then
      echo "$name läuft schon (PID $pid)"
      continue
    fi
    if port_busy "$port"; then
      echo "Port $port ist belegt, aber nicht von scripts/dev.sh gestartet. Prozess: $(ss -ltnpH "sport = :$port" | grep -o 'pid=[0-9]*' | head -1)" >&2
      echo "Diesen Prozess erst beenden." >&2
      exit 1
    fi
    # Eigene Prozessgruppe, damit stop auch die Kindprozesse (tsx, vite) erwischt.
    setsid bash -c "exec $cmd" >"$LOGS/$name.log" 2>&1 </dev/null &
    echo $! >"$LOGS/$name.pid"
    echo "$name gestartet (PID $!, Log $LOGS/$name.log)"
  done
  for svc in "${SERVICES[@]}"; do
    local name url
    name=$(field "$svc" 1); url=$(field "$svc" 3)
    for _ in $(seq 1 60); do
      curl -sf -o /dev/null "$url" && break
      if ! running_pid "$name" >/dev/null; then
        echo "$name ist beim Start abgebrochen. Letzte Zeilen aus $LOGS/$name.log:" >&2
        tail -n 20 "$LOGS/$name.log" >&2
        exit 1
      fi
      sleep 1
    done
    curl -sf -o /dev/null "$url" || { echo "$name antwortet nach 60 Sekunden nicht ($url), siehe $LOGS/$name.log" >&2; exit 1; }
  done
  status
}

stop() {
  load_services
  for svc in "${SERVICES[@]}"; do
    local name
    name=$(field "$svc" 1)
    if pid=$(running_pid "$name"); then
      kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid"
      for _ in $(seq 1 20); do kill -0 "$pid" 2>/dev/null || break; sleep 0.25; done
      kill -0 "$pid" 2>/dev/null && kill -KILL -- "-$pid" 2>/dev/null
      echo "$name beendet"
    else
      echo "$name lief nicht"
    fi
    rm -f "$LOGS/$name.pid"
  done
}

status() {
  load_services
  for svc in "${SERVICES[@]}"; do
    local name url state
    name=$(field "$svc" 1); url=$(field "$svc" 3)
    if pid=$(running_pid "$name"); then state="läuft (PID $pid)"; else state="nicht über dev.sh gestartet"; fi
    if curl -sf -o /dev/null "$url"; then state="$state, antwortet auf $url"; else state="$state, $url antwortet nicht"; fi
    echo "$name: $state"
  done
  docker compose -f docker-compose.dev.yml ps --format '{{.Service}}: {{.Status}}'
}

case "${1:-}" in
  start) start ;;
  stop) stop ;;
  restart) stop; start ;;
  status) status ;;
  logs) tail -n 50 -F "$LOGS/api.log" "$LOGS/web.log" ;;
  *) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
