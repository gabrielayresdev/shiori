#!/usr/bin/env bash
# Runs lint and build for each app passed as an argument (e.g. `checks.sh web api`).
# Apps that are not scaffolded yet (no package.json) are skipped.
set -euo pipefail

root=$(git rev-parse --show-toplevel)
status=0

for app in "$@"; do
  dir="$root/$app"
  if [ ! -f "$dir/package.json" ]; then
    echo "[checks] $app: no package.json, skipping"
    continue
  fi

  if [ -f "$dir/pnpm-lock.yaml" ]; then pm=pnpm
  elif [ -f "$dir/yarn.lock" ]; then pm=yarn
  else pm=npm
  fi

  for script in lint build; do
    if ! (cd "$dir" && node -e "process.exit(require('./package.json').scripts?.[process.argv[1]] ? 0 : 1)" "$script"); then
      echo "[checks] $app: missing \"$script\" script in package.json" >&2
      status=1
      continue
    fi
    echo "[checks] $app: $pm run $script"
    if ! (cd "$dir" && "$pm" run "$script"); then
      echo "[checks] $app: $script FAILED" >&2
      status=1
    fi
  done
done

exit $status
