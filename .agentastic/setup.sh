#!/usr/bin/env bash
set -euo pipefail

worktree="${AGENTASTIC_WORKTREE_PATH:-$(git rev-parse --show-toplevel)}"
main="${AGENTASTIC_MAIN_REPO_PATH:-$(dirname "$(git -C "$worktree" rev-parse --path-format=absolute --git-common-dir)")}"
cd "$worktree"

if [ "$(pwd -P)" = "$(cd "$main" && pwd -P)" ]; then
  echo "This is the main checkout. Nothing to set up."
  exit 0
fi

env_file="$worktree/.env.local"
lock="$(git rev-parse --path-format=absolute --git-common-dir)/agentastic-setup.lock"

read_env() {
  [ -f "$2" ] || return 0
  sed -n "s/^$1=//p" "$2" | tail -n 1 | tr -d '"'
}

write_env() {
  local tmp
  tmp="$(mktemp "$worktree/.env.local.XXXXXX")"
  grep -v "^$1=" "$env_file" > "$tmp" || true
  printf '%s="%s"\n' "$1" "$2" >> "$tmp"
  mv "$tmp" "$env_file"
}

take_lock() {
  local tries=0
  until mkdir "$lock" 2>/dev/null; do
    tries=$((tries + 1))
    if [ "$tries" -ge 120 ]; then
      echo "Another setup holds $lock. Delete that folder if none is running." >&2
      exit 1
    fi
    sleep 1
  done
  trap 'rmdir "$lock" 2>/dev/null || true' EXIT
}

release_lock() {
  rmdir "$lock" 2>/dev/null || true
  trap - EXIT
}

free_slot() {
  local used candidate
  used=" $(git worktree list --porcelain | sed -n 's/^worktree //p' | while IFS= read -r path; do
    read_env WORKTREE_SLOT "$path/.env.local"
  done | tr '\n' ' ') "
  for candidate in $(seq 1 15); do
    case "$used" in
      *" $candidate "*) ;;
      *) echo "$candidate"; return 0 ;;
    esac
  done
  echo "All 15 worktree slots are taken. Remove a worktree first." >&2
  return 1
}

compose() {
  docker compose -p cycling-without-age -f "$main/docker-compose.yml" "$@"
}

take_lock
fresh=""
slot="$(read_env WORKTREE_SLOT "$env_file")"
if [ -z "$slot" ]; then
  slot="$(free_slot)"
  fresh=1
  umask 077
  if [ -f "$main/.env.local" ]; then
    cp "$main/.env.local" "$env_file"
  else
    cp "$worktree/.env.example" "$env_file"
  fi
  name="$(basename "$worktree" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9\n' '_' | cut -c1-40)"
  port=$((3000 + slot * 10))
  write_env WORKTREE_SLOT "$slot"
  write_env DATABASE_URL "mysql://root:cwa@localhost:3307/cwa_wt${slot}_${name}"
  write_env REDIS_URL "redis://localhost:6380/$slot"
  write_env PORT "$port"
  write_env WORKER_PORT "$((port + 1))"
  write_env METRICS_PORT "$((port + 2))"
  write_env BETTER_AUTH_URL "http://localhost:$port"
fi
compose up -d --wait db redis mailpit rustfs
compose up -d rustfs-init
release_lock

database="$(read_env DATABASE_URL "$env_file")"
database="${database##*/}"
if [ -n "$fresh" ]; then
  compose exec -T redis redis-cli -n "$slot" flushdb
fi
compose exec -T db mysql -uroot -pcwa -e "CREATE DATABASE IF NOT EXISTS \`$database\`"

npm ci --prefer-offline --no-audit --no-fund
npx dotenv -e .env.local -- npx prisma migrate deploy
npx prisma generate
if [ "$(read_env WORKTREE_SEEDED "$env_file")" != "1" ]; then
  npm run db:seed
  write_env WORKTREE_SEEDED 1
fi

echo "Ready. Start the app with: npx dotenv -e .env.local -- npm run dev"
echo "URL: $(read_env BETTER_AUTH_URL "$env_file")"
