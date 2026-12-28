#!/usr/bin/env bash
set -euo pipefail

worktree="${AGENTASTIC_WORKTREE_PATH:-$(git rev-parse --show-toplevel)}"
main="${AGENTASTIC_MAIN_REPO_PATH:-$(dirname "$(git -C "$worktree" rev-parse --path-format=absolute --git-common-dir)")}"
env_file="$worktree/.env.local"

read_env() {
  [ -f "$env_file" ] || return 0
  sed -n "s/^$1=//p" "$env_file" | tail -n 1 | tr -d '"'
}

compose() {
  docker compose -p cycling-without-age -f "$main/docker-compose.yml" "$@"
}

slot="$(read_env WORKTREE_SLOT)"
database="$(read_env DATABASE_URL)"
database="${database##*/}"

case "$slot:$database" in
  [1-9]:cwa_wt"$slot"_* | 1[0-5]:cwa_wt"$slot"_*) ;;
  *)
    echo "No worktree database here. Nothing to remove."
    exit 0
    ;;
esac

compose exec -T db mysql -uroot -pcwa -e "DROP DATABASE IF EXISTS \`$database\`"
compose exec -T redis redis-cli -n "$slot" flushdb
echo "Removed $database and Redis index $slot."
