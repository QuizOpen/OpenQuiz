#!/usr/bin/env bash
# Räumt einen fertigen Worktree weg, das Gegenstück zu scripts/feature.sh:
# beendet seine Dev-Server, löscht seine Datenbank openquiz_<ordner> und entfernt den Worktree.
#
#   scripts/feature-remove.sh fragetyp-schaetzen            Ordnername unter .claude/worktrees/
#   scripts/feature-remove.sh feature/fragetyp-schaetzen    Branch
#   scripts/feature-remove.sh .claude/worktrees/…           Pfad
#
# Bricht ab, solange der Worktree nicht committete oder neue Dateien hat. Den Branch löscht es nur, wenn
# sein Pull Request gemergt ist (per gh); sonst bleibt er stehen.
set -euo pipefail

target=${1:-}
if [ -z "$target" ] || [ $# -gt 1 ]; then
  sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//' >&2
  exit 1
fi

want=$(realpath -m "$target")
main=$(dirname "$(git -C "$(dirname "$0")" rev-parse --path-format=absolute --git-common-dir)")
cd "$main"

# Worktree finden: Pfad, Branch oder Ordnername. Jeder Eintrag der Liste endet mit einer Leerzeile.
dir='' branch='' wt='' wt_branch=''
while read -r key value; do
  case $key in
    worktree) wt=$value ;;
    branch) wt_branch=${value#refs/heads/} ;;
    '')
      if [ "$wt" = "$want" ] || [ "$wt" = "$main/.claude/worktrees/$target" ] || [ "$wt_branch" = "$target" ]; then
        dir=$wt branch=$wt_branch
      fi
      wt='' wt_branch=''
      ;;
  esac
done < <(git worktree list --porcelain)

if [ -z "$dir" ]; then
  echo "Keinen Worktree zu „$target“ gefunden. Vorhandene: git worktree list" >&2
  exit 1
fi
if [ "$dir" = "$main" ]; then
  echo "$dir ist der Hauptordner, der bleibt." >&2
  exit 1
fi
if [ -n "$(git -C "$dir" status --porcelain)" ]; then
  echo "$dir hat nicht committete oder neue Dateien. Erst committen oder verwerfen:" >&2
  git -C "$dir" status --short >&2
  exit 1
fi

if [ -x "$dir/scripts/dev.sh" ] && ls "$dir"/.logs/*.pid >/dev/null 2>&1; then
  "$dir/scripts/dev.sh" stop
fi

# Nur die eigene Datenbank eines Worktrees, nie openquiz aus dem Hauptordner.
db=$(sed -n 's/^DATABASE_URL=//p' "$dir/.env" 2>/dev/null | tail -1 || true)
db=${db##*/}; db=${db%%\?*}
if [[ "$db" == openquiz_* ]]; then
  if docker compose -f docker-compose.dev.yml exec -T postgres dropdb -U openquiz --if-exists "$db" 2>/dev/null; then
    echo "Datenbank $db gelöscht"
  else
    echo "Datenbank $db nicht gelöscht (Postgres läuft nicht?). Später: docker compose -f docker-compose.dev.yml exec postgres dropdb -U openquiz $db" >&2
  fi
fi

git worktree remove "$dir"
echo "Worktree $dir entfernt"

[ -n "$branch" ] || exit 0
state=$(gh pr view "$branch" --json state -q .state 2>/dev/null || true)
if [ "$state" = MERGED ]; then
  git branch -D "$branch"
else
  echo "Branch $branch bleibt (Pull Request: ${state:-keiner gefunden}). Löschen: git branch -D $branch"
fi
