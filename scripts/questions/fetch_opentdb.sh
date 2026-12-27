#!/usr/bin/env bash
# Lädt alle Multiple-Choice-Fragen ausgewählter Kategorien aus Open Trivia DB.
# Aufruf: fetch_opentdb.sh <Zielordner>
# Die c<kategorie>_<n>.json im Zielordner werden erst ersetzt, wenn alle Kategorien geladen sind.
# Bei einem Abbruch (Fehlercode) bleibt der Ordner, wie er war.
set -euo pipefail
out=${1:?Zielordner fehlt}
mkdir -p "$out"
tmp=$(mktemp -d "$out/.fetch.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
versuche=6  # je Anfrage, und je Kategorie nach verlorenen Antworten

die() { echo "Abbruch: $*" >&2; exit 1; }

# request <pfad>: setzt r (Antwort) und code (response_code). Netz- und Parse-Fehler werden mit
# wachsender Pause wiederholt. lost=1 heißt: Eine gescheiterte Anfrage kann den Server erreicht haben,
# dann hält das Token ihre Fragen für ausgeliefert.
request() {
  local n=0 rc
  while :; do
    sleep 5.5
    rc=0
    r=$(curl -sS --connect-timeout 10 --max-time 60 "https://opentdb.com/$1") || rc=$?
    if [ $rc = 0 ] && code=$(printf '%s' "$r" | python3 -I -c 'import sys,json;print(int(json.load(sys.stdin)["response_code"]))' 2>/dev/null); then
      [ "$code" = 5 ] || return 0
      sleep 6  # rate limit
      continue
    fi
    # 6 und 7: Name nicht aufgelöst bzw. keine Verbindung, der Server hat also nichts ausgeliefert
    [ $rc = 6 ] || [ $rc = 7 ] || lost=1
    n=$((n+1))
    [ $n -lt $versuche ] || die "$1: nach $n Versuchen keine brauchbare Antwort (curl $rc)"
    echo "Fehler bei $1 (curl $rc), neuer Versuch in $((n*10)) s" >&2
    sleep $((n*10))
  done
}

new_token() {
  request 'api_token.php?command=request'
  [ "$code" = 0 ] || die "kein Token (response_code $code)"
  token=$(printf '%s' "$r" | python3 -I -c 'import sys,json;print(json.load(sys.stdin)["token"])')
}

new_token
for cat in 10 11 12 13 14 17 18 19 20 21 22 23 24 25 27 28 30; do
  neu=0
  while :; do
    i=0; lost=0
    # reicht es nicht mehr für die Menge (response_code 1 oder 4): kleinere Restmenge holen
    for a in 50 25 10 5 1; do
      while :; do
        request "api.php?amount=$a&category=$cat&type=multiple&encode=url3986&token=$token"
        [ $lost = 0 ] || break 2
        case $code in
          0) printf '%s\n' "$r" > "$tmp/c${cat}_$i.json"; i=$((i+1)) ;;
          1|4) break ;;
          *) die "cat $cat: response_code $code" ;;
        esac
      done
    done
    [ $lost = 1 ] || break
    # Antwort verloren: Kategorie mit neuem Token von vorn, sonst fehlen ihre Fragen
    neu=$((neu+1))
    [ $neu -lt $versuche ] || die "cat $cat: $neu Mal eine Antwort verloren"
    echo "cat $cat: Antwort verloren, beginne die Kategorie neu" >&2
    rm -f "$tmp/c${cat}_"*.json
    new_token
  done
  [ "$i" -gt 0 ] || die "cat $cat: keine Fragen"
  echo "cat $cat: $i pages"
done

rm -f "$out"/c*_*.json
mv "$tmp"/c*_*.json "$out"/
echo DONE
