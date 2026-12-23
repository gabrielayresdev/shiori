#!/usr/bin/env bash
# Production deploy, run on the VPS as the `deploy` user (docs/ci-cd.md).
# Usage: deploy/deploy.sh <sha>. GitHub Actions calls it through the forced
# command in authorized_keys, passing the commit it tested as the SSH command
# (SSH_ORIGINAL_COMMAND). To roll back, run it by hand with an older sha.
# Only commits on origin/main are accepted.
set -euo pipefail

keep=10
# <project name>_<volume> from compose.yml.
pg_volume=shiori_pg_data

backup() {
  local volumes file
  # Its own assignment, so a failing docker command stops the deploy.
  volumes=$(docker volume ls -q)
  if ! grep -qx "$pg_volume" <<< "$volumes"; then
    echo "[deploy] no database volume yet (first deploy), skipping the backup"
    return
  fi
  # A working postgres is dumped as it is, before anything touches it. One that
  # is down still has data to back up: `up` applies the checked-out compose.yml,
  # so a deploy or rollback can repair what an earlier commit broke. If it still
  # can't start, stop here: never migrate without a dump.
  if ! docker compose exec -T postgres sh -c 'pg_isready -q -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < /dev/null; then
    docker compose up -d --wait --wait-timeout 120 postgres
  fi
  mkdir -p backups
  file="backups/$(date -u +%Y%m%dT%H%M%SZ).dump"
  echo "[deploy] pg_dump to $file"
  (
    umask 077
    docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$file.tmp"
  )
  mv "$file.tmp" "$file"
  ls -1t backups/*.dump | tail -n +$((keep + 1)) | xargs -r rm --
}

checkout() {
  local sha=$1
  if ! [[ $sha =~ ^[0-9a-f]{40}$ ]]; then
    echo "[deploy] expected a full commit sha, got: ${sha:-nothing}" >&2
    exit 2
  fi
  # Config belongs in the .env.* files (untracked): an edited tracked file would
  # block the checkout or ride along unnoticed.
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo "[deploy] the clone has local changes to tracked files; commit them or run git checkout -- ." >&2
    git status --short --untracked-files=no >&2
    exit 2
  fi
  git fetch -q origin main
  if ! git merge-base --is-ancestor "$sha" origin/main; then
    echo "[deploy] $sha is not on origin/main" >&2
    exit 2
  fi
  # Older commits lack this script: checking one out would break the forced command.
  if ! git cat-file -e "$sha:deploy/deploy.sh" 2>/dev/null; then
    echo "[deploy] $sha predates deploy/deploy.sh; roll back by hand (docs/ci-cd.md §7)" >&2
    exit 2
  fi
  git checkout -q --detach "$sha"
}

# Caddy does not pick up Caddyfile changes on its own. If `up` has just recreated
# the container, its admin endpoint takes a moment to listen.
reload_caddy() {
  local attempt
  for attempt in {1..10}; do
    if docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile; then
      return
    fi
    echo "[deploy] caddy reload failed (attempt $attempt of 10)" >&2
    sleep 2
  done
  return 1
}

main() {
  cd "$(dirname "$0")/.."
  if [ "${1:-}" != --checked-out ]; then
    checkout "${SSH_ORIGINAL_COMMAND:-${1:-}}"
    # Run the checked-out version of this script.
    exec deploy/deploy.sh --checked-out
  fi

  echo "[deploy] $(git log -1 --format='%h %s')"
  backup
  # caddy and postgres use floating tags (caddy:2, postgres:17): pick up patches.
  docker compose pull -q caddy postgres
  docker compose build
  # On its own, before `up` replaces the old api: if the migration fails, the
  # old version keeps running. `up` runs migrate again, with nothing to apply.
  docker compose run --rm -T migrate < /dev/null
  docker compose up -d --remove-orphans
  reload_caddy
  docker image prune -f
  echo "[deploy] done"
}

# Everything runs from main, parsed before the checkout rewrites this file.
main "$@"; exit
