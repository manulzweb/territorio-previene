#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

env_file=.env.demo.local
if [ ! -s "$env_file" ]; then
  umask 077
  temp_file=$(mktemp .env.demo.XXXXXX)
  trap 'rm -f "$temp_file"' EXIT HUP INT TERM
  random_hex() {
    od -An -N32 -tx1 /dev/urandom | tr -d ' \n'
  }
  {
    printf 'DB_PASSWORD=%s\n' "$(random_hex)"
    printf 'REDIS_PASSWORD=%s\n' "$(random_hex)"
    printf 'BETTER_AUTH_SECRET=%s\n' "$(random_hex)"
  } > "$temp_file"
  # An overlapping invocation must retain the first generated configuration.
  ln "$temp_file" "$env_file" 2>/dev/null || test -s "$env_file"
  rm -f "$temp_file"
  trap - EXIT HUP INT TERM
fi

export FRONTEND_BIND=127.0.0.1 FRONTEND_PORT=3021
export BETTER_AUTH_URL=http://localhost:3021 TRUSTED_ORIGINS=http://localhost:3021
# Keep demo credentials and storage separate from the deployment.
if [ "$#" -eq 0 ]; then
  set -- up --build --wait
fi
exec env -u DB_PASSWORD -u REDIS_PASSWORD -u BETTER_AUTH_SECRET -u DB_USERNAME -u DB_NAME \
  docker compose --project-name previa-demo --env-file "$env_file" \
  -f docker-compose.yml -f compose.demo.yaml "$@"
