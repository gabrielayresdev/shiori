#!/usr/bin/env bash
# Production deploy, run on the VPS as the `deploy` user (docs/ci-cd.md).
# Usage: deploy/deploy.sh <sha>. GitHub Actions calls it through the forced
# command in authorized_keys, passing the commit it tested as the SSH command
# (SSH_ORIGINAL_COMMAND). To roll back, run it by hand with an older sha.
# Only commits on origin/main are accepted.
set -euo pipefail

keep=10

backup() {
  if [ -z "$(docker compose ps --status running -q postgres)" ]; then
    echo "[deploy] postgres is not running, skipping the backup"
    return
  fi
  mkdir -p backups
  local file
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
  # migrate runs before api (depends_on in compose.yml).
  docker compose up -d --remove-orphans
  # The Caddyfile is a bind mount: Caddy does not pick up changes on its own.
  docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
  docker image prune -f
  echo "[deploy] done"
}

# Everything runs from main, parsed before the checkout rewrites this file.
main "$@"; exit
