#!/usr/bin/env bash
# Lokale Entwicklungsumgebung im Hintergrund: Postgres und Mailpit (Docker), API (Port 3000), Web (Port 5173).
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

# name|Port|Prüf-URL|Befehl
SERVICES=(
  "api|3000|http://127.0.0.1:3000/api/health|npm run dev -w @openquiz/api"
  "web|5173|http://localhost:5173/|npm run dev -w @openquiz/web -- --strictPort"
)

field() { cut -d'|' -f"$2" <<<"$1"; }

running_pid() {
  local pidfile="$LOGS/$1.pid"
  [ -f "$pidfile" ] || return 1
  local pid
  pid=$(cat "$pidfile")
  kill -0 "$pid" 2>/dev/null && echo "$pid"
}

port_busy() { ss -ltn "sport = :$1" | grep -q LISTEN; }

start() {
  docker compose -f docker-compose.dev.yml up -d --wait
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
  *) sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
