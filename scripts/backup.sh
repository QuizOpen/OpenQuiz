#!/bin/sh
# Sichert die Datenbank (Verbindung über PG*-Umgebungsvariablen) als komprimierten Dump
# und löscht Sicherungen, die älter als KEEP_DAYS Tage sind.
set -eu
DIR="${BACKUP_DIR:-/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
mkdir -p "$DIR"
FILE="$DIR/openquiz-$(date +%Y-%m-%d_%H%M%S).sql.gz"
# pg_dump komprimiert selbst: Hinter einer Pipe zählte nur der Status von gzip, ein gescheiterter Dump gälte als Sicherung.
pg_dump --no-owner -Z 6 -f "$FILE.tmp"
mv "$FILE.tmp" "$FILE"
find "$DIR" -name 'openquiz-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
echo "Sicherung geschrieben: $FILE"
