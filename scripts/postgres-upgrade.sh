#!/usr/bin/env bash
# Einmaliger Umzug der Datenbank von PostgreSQL 16 (Volume pgdata) auf PostgreSQL 19 (Volume postgres-data).
#
#   scripts/postgres-upgrade.sh          Produktion (docker-compose.yml), im Server-Verzeichnis
#   scripts/postgres-upgrade.sh --dev    Entwicklung (docker-compose.dev.yml), alle Datenbanken aller Worktrees
#
# Ein neues Major-Release liest die Dateien des alten nicht. Das Script stoppt alle Dienste, startet Postgres 16
# auf dem alten Volume, sichert dort jede Datenbank mit pg_dump aus Postgres 19 und spielt sie in Postgres 19 auf
# dem neuen Volume ein. Danach vergleicht es die Zeilenzahl jeder Tabelle und startet die Dienste wieder.
# Die Dumps bleiben in postgres-upgrade-<Zeit>/, das alte Volume bleibt zum Zurückrollen erhalten.
set -euo pipefail
cd "$(dirname "$0")/.."

OLD_IMAGE=postgres:16-alpine@sha256:e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93
NEW_IMAGE=postgres:19-alpine@sha256:6b82e2d3451fb17269ec8993e3aaad8e02f8d729c8c207a0a3cb83a3e938b6b8
OLD_VOLUME_KEY=pgdata
NEW_VOLUME_KEY=postgres-data
export PGUSER=openquiz

compose=(docker compose)
case "${1:-}" in
  '') ;;
  --dev) compose+=(-f docker-compose.dev.yml) ;;
  *) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 1 ;;
esac

volume_exists() { docker volume inspect "$1" >/dev/null 2>&1; }

project=$("${compose[@]}" config | sed -n 's/^name: //p' | head -n 1)
old_volume=${project}_$OLD_VOLUME_KEY
new_volume=${project}_$NEW_VOLUME_KEY

if ! grep -qx "${NEW_IMAGE%@*}" < <("${compose[@]}" config --images | sed 's/@.*//'); then
  echo "Die Compose-Datei nutzt nicht ${NEW_IMAGE%@*}. Erst den aktuellen Stand holen (git pull)." >&2
  exit 1
fi
if ! volume_exists "$old_volume"; then
  echo "Kein Volume $old_volume mit Daten aus PostgreSQL 16, nichts zu tun."
  exit 0
fi
if volume_exists "$new_volume"; then
  echo "Das Volume $new_volume gibt es schon, das Script füllt nur ein neues. Zwei Fälle:" >&2
  echo "- Der Umzug ist schon gelaufen: nichts zu tun. Läuft alles, gibt docker volume rm $old_volume den Platz frei." >&2
  echo "- PostgreSQL 19 lief schon ohne Umzug, mit leerer Datenbank. Nur dann das neue Volume verwerfen und neu starten:" >&2
  echo "  ${compose[*]} down && docker volume rm $new_volume && $0${1:+ $1}" >&2
  exit 1
fi

dir=postgres-upgrade-$(date +%Y-%m-%d_%H%M%S)
mkdir -p "$dir"
old=${project}-postgres16-upgrade

cleanup() {
  status=$?
  docker rm -f "$old" >/dev/null 2>&1 || true
  if [ "$status" -ne 0 ]; then
    echo >&2
    echo "Abgebrochen. Das alte Volume $old_volume ist unverändert, die Dumps liegen in $dir." >&2
    echo "Zurück zu PostgreSQL 16: vorherigen Stand der Compose-Datei auschecken und ${compose[*]} up -d." >&2
    if volume_exists "$new_volume"; then
      echo "Neuer Versuch: ${compose[*]} down && docker volume rm $new_volume, dann dieses Script erneut." >&2
    fi
  fi
}
trap cleanup EXIT

# Psql-Befehle gegen den alten Server laufen mit den Programmen aus Postgres 19 (so empfiehlt es die Doku für
# pg_dump) im Netzwerk des alten Containers; Verbindungen über 127.0.0.1 brauchen dort kein Passwort.
old_run() { docker run --rm -i --network "container:$old" -e PGUSER -e PGHOST=127.0.0.1 "$NEW_IMAGE" "$@"; }
new_run() { "${compose[@]}" exec -T -e PGUSER postgres "$@"; }

wait_ready() {
  for _ in $(seq 1 60); do
    "$@" pg_isready -q -h 127.0.0.1 && return 0
    sleep 1
  done
  echo "Postgres antwortet nach 60 Sekunden nicht." >&2
  return 1
}

# Jede Tabelle mit Zeilenzahl, sortiert: vorher und nachher gleich, sonst fehlt etwas.
COUNTS_SQL="SELECT format('%I.%I %s', table_schema, table_name,
  (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text)
FROM information_schema.tables
WHERE table_type = 'BASE TABLE' AND table_schema NOT IN ('pg_catalog', 'information_schema')
ORDER BY 1"

echo "==> Stoppe alle Dienste"
"${compose[@]}" stop

echo "==> Starte PostgreSQL 16 auf $old_volume"
docker run -d --name "$old" -v "$old_volume":/var/lib/postgresql/data "$OLD_IMAGE" >/dev/null
wait_ready old_run

roles=$(old_run psql -d postgres -tAc "SELECT rolname FROM pg_roles WHERE rolname !~ '^pg_' AND rolname <> current_user")
if [ -n "$roles" ]; then
  echo "Weitere Rollen außer $PGUSER gefunden ($roles). Die übernimmt das Script nicht; bitte von Hand umziehen." >&2
  exit 1
fi
mapfile -t dbs < <(old_run psql -d postgres -tAc "SELECT datname FROM pg_database WHERE NOT datistemplate AND datname <> 'postgres' ORDER BY 1")
if [ "${#dbs[@]}" -eq 0 ]; then
  echo "Keine Datenbank im alten Server gefunden." >&2
  exit 1
fi

for db in "${dbs[@]}"; do
  echo "==> Sichere $db"
  old_run pg_dump -Fc -d "$db" >"$dir/$db.dump"
  old_run psql -d "$db" -tAc "$COUNTS_SQL" >"$dir/$db.before"
done
docker rm -f "$old" >/dev/null

echo "==> Starte PostgreSQL 19 auf $new_volume"
"${compose[@]}" up -d postgres
# Erst TCP prüfen: Während der Ersteinrichtung nimmt Postgres nur Verbindungen über den Socket an und startet danach neu.
wait_ready new_run

for db in "${dbs[@]}"; do
  echo "==> Spiele $db ein"
  if [ "$(new_run psql -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$db'")" != 1 ]; then
    new_run createdb "$db"
  fi
  new_run pg_restore --no-owner --exit-on-error -d "$db" <"$dir/$db.dump"
  new_run psql -d "$db" -tAc "$COUNTS_SQL" >"$dir/$db.after"
  if ! diff -u "$dir/$db.before" "$dir/$db.after" >&2; then
    echo "Die Zeilenzahlen in $db weichen ab (siehe oben)." >&2
    exit 1
  fi
done

echo "==> Aktualisiere die Statistiken"
new_run vacuumdb --all --analyze-only --quiet

# Für scripts/deploy.sh: Der Umzug ist vollständig, auch wenn das alte Volume noch da ist.
if [ "${1:-}" != --dev ]; then touch .postgres-upgraded; fi

echo "==> Starte alle Dienste"
"${compose[@]}" up -d

echo
echo "Fertig: ${#dbs[@]} Datenbank(en) laufen jetzt auf $("${compose[@]}" exec -T postgres postgres --version)."
echo "Das alte Volume bleibt erhalten. Läuft alles, gibt es den Platz frei mit: docker volume rm $old_volume"
