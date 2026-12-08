#!/usr/bin/env bash
# Neue Aufgabe in eigenem Branch und eigenem Worktree, damit parallele Sessions sich nicht stören.
#
#   scripts/feature.sh feature/fragetyp-schaetzen          Branch von origin/main, Worktree .claude/worktrees/fragetyp-schaetzen
#   scripts/feature.sh fix/login-link feature/neue-fragen  Branch von einem anderen Stand
#
# Branch-Präfixe: feature, fix, refactor, docs, chore. Kopiert die Dateien aus .worktreeinclude (z. B. .env)
# und installiert die Abhängigkeiten. Eigene Ports und Datenbank vergibt scripts/dev.sh beim ersten Start.
# Danach in Claude Code: EnterWorktree mit dem ausgegebenen Pfad; im Terminal: cd dorthin.
# Aufräumen nach dem Merge: scripts/feature-remove.sh <name>.
set -euo pipefail

branch=${1:-}
base=${2:-origin/main}
if [[ ! "$branch" =~ ^(feature|fix|refactor|docs|chore)/[a-z0-9][a-z0-9._-]*$ ]]; then
  sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//' >&2
  exit 1
fi

main=$(dirname "$(git -C "$(dirname "$0")" rev-parse --path-format=absolute --git-common-dir)")
cd "$main"
name=${branch#*/}
dir=$main/.claude/worktrees/$name

if git show-ref --verify -q "refs/heads/$branch"; then
  echo "Branch $branch gibt es schon. Vorhandene Worktrees: git worktree list" >&2
  exit 1
fi
if [ -e "$dir" ]; then
  echo "$dir gibt es schon." >&2
  exit 1
fi

if [ "$base" = origin/main ]; then
  git fetch -q origin main || echo "git fetch fehlgeschlagen, nehme den lokalen Stand von origin/main." >&2
fi
# --no-track: sonst wäre origin/main das Upstream, und ein git push zielte auf main.
git worktree add -q --no-track -b "$branch" "$dir" "$base"

if [ -f .worktreeinclude ]; then
  grep -vE '^\s*(#|$)' .worktreeinclude | while read -r entry; do
    entry=${entry%/}
    if [ -e "$entry" ] && [ ! -e "$dir/$entry" ]; then
      mkdir -p "$(dirname "$dir/$entry")"
      cp -a "$entry" "$dir/$entry"
    fi
  done
fi

echo "Installiere Abhängigkeiten in $dir …"
(cd "$dir" && npm ci --no-audit --no-fund --prefer-offline --loglevel=error)

echo
echo "Branch $branch in $dir (Basis $base)."
echo "Claude Code: EnterWorktree mit path=$dir"
